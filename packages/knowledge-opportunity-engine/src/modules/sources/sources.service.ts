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
    attempt("sources.get", () => {
      const source = store.findSource(userId, id);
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
          store.transaction(() => {
            const change = store.saveDocument(document);
            return { documentId: document.id, change };
          }),
        );
      }),
    sync: (userId: string, id: string) =>
      Effect.gen(function* () {
        const source = yield* sourceFor(userId, id);
        const connector = connectors[source.definition.kind];
        if (!connector.capabilities.sync || source.status !== "active")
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
        const batch = yield* Effect.either(connector.sync(source));
        const finishedAt = yield* now;
        if (batch._tag === "Left") {
          return yield* attempt("ingestion.failure", () =>
            store.transaction(() => {
              const failed: IngestionRun = {
                ...run,
                status: "failed",
                finishedAt,
                error: batch.left.kind,
              };
              store.finishRun(failed);
              store.updateSource({
                ...source,
                lastError: batch.left.kind,
                nextSyncAt: new Date(
                  Date.parse(finishedAt) + 60_000,
                ).toISOString(),
              });
              return failed;
            }),
          );
        }
        return yield* attempt("ingestion.commit", () =>
          store.transaction(() => {
            const completed: IngestionRun = {
              ...run,
              status: "succeeded",
              finishedAt,
            };
            for (const item of batch.right.documents)
              completed[
                store.saveDocument(
                  normalizeDocument(userId, source, item, finishedAt),
                )
              ]++;
            const clean = { ...source };
            delete clean.lastError;
            store.updateSource({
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
            store.finishRun(completed);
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
