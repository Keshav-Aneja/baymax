import { paperDocument } from "../scholarly/paper.policy.ts";
import { randomUUID } from "node:crypto";
import { Context, Effect, Layer } from "effect";
import type {
  GatewaySearchInput,
  PaperRecord,
  DocumentInput,
  GatewaySearchResult,
  ToolExecution,
} from "@baymax/contracts/knowledge-opportunities";
import {
  SearchRegistry,
  ToolLedger,
  type SearchAdapter,
} from "../../ports/research-gateway.ts";
import { KnowledgeStore } from "../../ports/repository.ts";
import { attempt, now } from "../../shared/operation.ts";
import { defineSource, normalizeDocument } from "../sources/source.policy.ts";
import {
  asDiscoveryReference,
  searchStatus,
  uniqueCandidates,
} from "./gateway.policy.ts";
import { OpportunityError } from "../../shared/errors.ts";

const makeGateway = Effect.gen(function* () {
  const registry = yield* SearchRegistry;
  const ledger = yield* ToolLedger;
  const store = yield* KnowledgeStore;
  function execute(
    userId: string,
    input: GatewaySearchInput,
    adapter: SearchAdapter,
  ) {
    return Effect.gen(function* () {
      const startedAt = yield* now;
      const initial: ToolExecution = {
        id: randomUUID(),
        userId,
        provider: adapter.capability.provider,
        status: "reserved",
        startedAt,
        reserved: true,
        resultCount: 0,
        documentIds: [],
        inserted: 0,
        revised: 0,
        unchanged: 0,
      };
      const reservation = yield* attempt("gateway.reserve", () =>
        ledger.reserve(initial, adapter.capability),
      );
      if (!reservation.reserved) return reservation;
      const work = Effect.gen(function* () {
        const result = yield* Effect.either(
          adapter.searchPapers
            ? adapter.searchPapers(input.query, input.limit).pipe(
                Effect.map(
                  (
                    papers,
                  ): {
                    documents: readonly DocumentInput[];
                    papers: PaperRecord[] | undefined;
                  } => ({
                    documents: papers.map(paperDocument),
                    papers: [...papers],
                  }),
                ),
              )
            : adapter
                .search(input.query, input.limit)
                .pipe(
                  Effect.map((documents) => ({ documents, papers: undefined })),
                ),
        );

        const finishedAt = yield* now;
        if (result._tag === "Left")
          return {
            ...reservation,
            status:
              result.left.kind === "provider-rate-limit"
                ? ("deferred" as const)
                : ("failed" as const),
            reason: result.left.kind,
            finishedAt,
          };
        const documents = uniqueCandidates(result.right.documents, input.limit);
        const source = yield* attempt("gateway.source", () =>
          store.registerSource(
            userId,
            defineSource(
              userId,
              {
                kind: "gateway",
                name: "Research Gateway / " + reservation.provider,
                provider: adapter.capability.provider,
                access: "private",
              },
              finishedAt,
            ),
          ),
        );
        return yield* attempt("gateway.ingest", () =>
          store.transaction(async (tx) => {
            if (
              result.right.papers &&
              adapter.capability.provider === "openalex"
            )
              await tx.saveScholarlyObservation(userId, {
                executionId: reservation.id,
                provider: "openalex",
                observedAt: finishedAt,
                result: { kind: "papers", papers: result.right.papers },
              });
            const execution: ToolExecution = {
              ...reservation,
              status: "succeeded",
              finishedAt,
              resultCount: documents.length,
            };
            for (const candidate of documents) {
              const document =
                adapter.capability.evidence === "discovery-only"
                  ? asDiscoveryReference(candidate)
                  : candidate;
              const saved = await tx.saveDocument(
                normalizeDocument(userId, source, document, finishedAt),
              );
              execution[saved.change]++;
              if (!execution.documentIds.includes(saved.documentId))
                execution.documentIds.push(saved.documentId);
            }
            return execution;
          }),
        );
      }).pipe(
        Effect.catchAll(() =>
          Effect.map(now, (finishedAt): ToolExecution => ({
            ...reservation,
            status: "failed",
            reason: "storage",
            finishedAt,
          })),
        ),
        Effect.onInterrupt(() =>
          Effect.flatMap(now, (finishedAt) =>
            attempt("gateway.interrupted", () =>
              ledger.finish({
                ...reservation,
                status: "failed",
                reason: "interrupted",
                finishedAt,
              }),
            ),
          ).pipe(Effect.ignore),
        ),
      );
      const execution = yield* work;
      yield* attempt("gateway.finish", () => ledger.finish(execution));
      return execution;
    });
  }
  return {
    capabilities: () =>
      Effect.succeed(
        Object.values(registry).map((adapter) => adapter.capability),
      ),
    history: (userId: string) =>
      attempt("gateway.history", () => ledger.history(userId)),
    search: (
      userId: string,
      input: GatewaySearchInput,
    ): Effect.Effect<GatewaySearchResult, OpportunityError> =>
      Effect.gen(function* () {
        if (input.consent !== true)
          return yield* Effect.fail(
            new OpportunityError({
              kind: "InvalidInput",
              message: "Explicit external search consent is required",
            }),
          );
        const executions = yield* Effect.forEach(
          input.providers,
          (provider) => execute(userId, input, registry[provider]),
          { concurrency: 2 },
        );
        return { status: searchStatus(executions), executions };
      }),
  };
});
export class ResearchGateway extends Context.Tag("@baymax/ResearchGateway")<
  ResearchGateway,
  Effect.Effect.Success<typeof makeGateway>
>() {
  static readonly layer = Layer.effect(this, makeGateway);
}
