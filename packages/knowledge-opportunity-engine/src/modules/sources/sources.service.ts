import { randomUUID } from "node:crypto";
import { Context, Effect, Layer } from "effect";
import type {
  ImportInput,
  IngestionRun,
  SourceInput,
} from "@baymax/contracts/knowledge-opportunities";
import { KnowledgeStore } from "../../ports/repository.ts";
import { Connectors } from "../../ports/connector.ts";
import { OpportunityError } from "../../shared/errors.ts";
import { attempt, now } from "../../shared/operation.ts";
import { defineSource, normalizeDocument } from "./source.policy.ts";

const makeSources = Effect.gen(function* () {
  const store = yield* KnowledgeStore;
  const connectors = yield* Connectors;
  const sourceFor = (userId: string, id: string) =>
    attempt("sources.get", async () => {
      const source = await store.findSource(userId, id);
      if (!source)
        throw new OpportunityError({
          kind: "NotFound",
          message: "Source not found",
        });
      return source;
    });
  return {
    register: (userId: string, input: SourceInput) =>
      Effect.gen(function* () {
        if (input.kind === "gateway")
          return yield* Effect.fail(
            new OpportunityError({
              kind: "InvalidInput",
              message: "Gateway sources are managed by the research gateway",
            }),
          );
        const at = yield* now;
        return yield* attempt("sources.register", () =>
          store.registerSource(userId, defineSource(userId, input, at)),
        );
      }),
    list: (userId: string) =>
      attempt("sources.list", () => store.listSources(userId)),
    capabilities: () =>
      Effect.succeed(
        Object.entries(connectors).map(([kind, connector]) => ({
          kind,
          ...connector.capabilities,
        })),
      ),
    documents: (userId: string, limit: number) =>
      attempt("documents.list", () => store.documents(userId, limit)),
    versions: (userId: string, id: string) =>
      attempt("documents.versions", () => store.documentVersions(userId, id)),
    runs: (userId: string, id: string) =>
      sourceFor(userId, id).pipe(
        Effect.flatMap(() =>
          attempt("sources.runs", () => store.runs(userId, id)),
        ),
      ),
    importDocument: (userId: string, input: ImportInput) =>
      Effect.gen(function* () {
        const source = yield* sourceFor(userId, input.sourceId);
        if (source.definition.kind !== "manual")
          return yield* Effect.fail(
            new OpportunityError({
              kind: "InvalidInput",
              message: "Imports require a manual source",
            }),
          );
        const at = yield* now;
        const document = normalizeDocument(userId, source, input.document, at);
        return yield* attempt("documents.import", () =>
          store.transaction(async (store) => {
            return store.saveDocument(document);
          }),
        );
      }),
    sync: (userId: string, id: string) =>
      Effect.gen(function* () {
        const source = yield* sourceFor(userId, id);
        const connector = connectors[source.definition.kind];
        if (
          !connector.capabilities.sync ||
          !["active", "trial"].includes(source.status)
        )
          return yield* Effect.fail(
            new OpportunityError({
              kind: "InvalidInput",
              message: "Source cannot be synchronized",
            }),
          );
        const startedAt = yield* now;
        const run: IngestionRun = {
          id: randomUUID(),
          sourceId: id,
          userId,
          status: "running",
          startedAt,
          inserted: 0,
          revised: 0,
          unchanged: 0,
        };
        yield* attempt("ingestion.claim", () => store.claimRun(run));
        const batch = yield* Effect.either(
          connector.sync(source).pipe(
            Effect.onInterrupt(() =>
              Effect.flatMap(now, (finishedAt) =>
                attempt("ingestion.interrupted", () =>
                  store.transaction(async (store) => {
                    await store.finishRun({
                      ...run,
                      status: "failed",
                      finishedAt,
                      error: "interrupted",
                    });
                    await store.updateSource({
                      ...source,
                      lastError: "interrupted",
                      nextSyncAt: new Date(
                        Date.parse(finishedAt) + 60_000,
                      ).toISOString(),
                    });
                  }),
                ).pipe(Effect.ignore),
              ),
            ),
          ),
        );
        const finishedAt = yield* now;
        if (batch._tag === "Left") {
          return yield* attempt("ingestion.failure", () =>
            store.transaction(async (store) => {
              const failed: IngestionRun = {
                ...run,
                status: "failed",
                finishedAt,
                error: batch.left.kind,
              };
              await store.finishRun(failed);
              const recent = await store.runs(userId, id);
              const firstSuccess = recent.findIndex(
                (item) => item.status === "succeeded",
              );
              const failures = (
                firstSuccess < 0 ? recent : recent.slice(0, firstSuccess)
              ).filter((item) => item.status === "failed").length;
              const delay = Math.min(
                3600_000,
                60_000 * 2 ** Math.min(6, Math.max(0, failures - 1)),
              );
              await store.updateSource({
                ...source,
                lastError: batch.left.kind,
                nextSyncAt: new Date(
                  Date.parse(finishedAt) + delay,
                ).toISOString(),
              });
              return failed;
            }),
          );
        }
        return yield* attempt("ingestion.commit", () =>
          store.transaction(async (store) => {
            const completed: IngestionRun = {
              ...run,
              status: "succeeded",
              finishedAt,
            };
            for (const item of batch.right.documents)
              completed[
                (
                  await store.saveDocument(
                    normalizeDocument(userId, source, item, finishedAt),
                  )
                ).change
              ]++;
            const clean = { ...source };
            delete clean.lastError;
            await store.updateSource({
              ...clean,
              lastSuccessfulSyncAt: finishedAt,
              nextSyncAt: new Date(
                Date.parse(finishedAt) + 3600_000,
              ).toISOString(),
              ...(batch.right.cursor === undefined
                ? {}
                : { cursor: batch.right.cursor }),
              ...(batch.right.etag === undefined
                ? {}
                : { etag: batch.right.etag }),
            });
            await store.finishRun(completed);
            return completed;
          }),
        );
      }),
  };
});
export class Sources extends Context.Tag("@baymax/KnowledgeSources")<
  Sources,
  Effect.Effect.Success<typeof makeSources>
>() {
  static readonly layer = Layer.effect(this, makeSources);
}
