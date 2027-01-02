import { validateEmergingResult } from "./observation.policy.ts";
import { Context, Effect, Layer } from "effect";
import type {
  EmergingRequest,
  EmergingResponse,
  EmergingProvider,
  EmergingObservation,
  EmergingSignal,
  ToolExecution,
} from "@baymax/contracts/knowledge-opportunities";
import { EmergingRegistry, type EmergingCall } from "../../ports/emerging.ts";
import { KnowledgeStore } from "../../ports/repository.ts";
import {
  ToolLedger,
  SearchProviderError,
} from "../../ports/research-gateway.ts";
import { attempt, now } from "../../shared/operation.ts";
import { OpportunityError } from "../../shared/errors.ts";
import {
  runReservedExecution,
  type ReservedOutcome,
} from "../research-gateway/execution.service.ts";
import { searchStatus } from "../research-gateway/gateway.policy.ts";
import { defineSource, normalizeDocument } from "../sources/source.policy.ts";
import { clusterSignals, signalDocument } from "./lineage.policy.ts";

const makeEmerging = Effect.gen(function* () {
  const store = yield* KnowledgeStore,
    registry = yield* EmergingRegistry,
    ledger = yield* ToolLedger;
  function execute(
    owner: string,
    provider: EmergingProvider,
    input: EmergingCall,
  ) {
    return runReservedExecution<EmergingObservation>(
      ledger,
      owner,
      provider,
      registry[provider].quota,
      (reservation) =>
        Effect.gen(function* () {
          const result = yield* Effect.either(
            registry[provider].execute(input).pipe(
              Effect.flatMap((raw) =>
                Effect.try({
                  try: () =>
                    validateEmergingResult(
                      provider,
                      input.kind === "hn-feed" ? "feed-ids" : "signals",
                      "limit" in input ? input.limit : 1,
                      raw,
                    ),
                  catch: () =>
                    new SearchProviderError({ kind: "invalid-data" }),
                }),
              ),
            ),
          );
          const finishedAt = yield* now;
          if (result._tag === "Left")
            return {
              execution: {
                ...reservation,
                status:
                  result.left.kind === "provider-rate-limit"
                    ? "deferred"
                    : "failed",
                reason: result.left.kind,
                finishedAt,
              },
            } satisfies ReservedOutcome<EmergingObservation>;
          const observation: EmergingObservation = {
            executionId: reservation.id,
            provider,
            observedAt: finishedAt,
            result: result.right,
          };
          const signals =
            observation.result.kind === "signals"
              ? observation.result.signals
              : [];
          // Feed IDs and empty results are audited without creating a subscription.
          const source = signals.length
            ? yield* attempt("emerging.source", () =>
                store.registerSource(
                  owner,
                  defineSource(
                    owner,
                    {
                      kind: "gateway",
                      name: "Research Gateway / " + provider,
                      provider,
                      access: "private",
                    },
                    finishedAt,
                  ),
                ),
              )
            : undefined;
          return yield* attempt("emerging.ingest", () =>
            store.transaction(async (tx) => {
              await tx.saveEmergingObservation(owner, observation);
              const execution: ToolExecution = {
                ...reservation,
                status: "succeeded",
                finishedAt,
                resultCount:
                  observation.result.kind === "signals"
                    ? signals.length
                    : observation.result.ids.length,
              };
              if (source) {
                const documents = new Map(
                  signals.map((signal) => [
                    signal.targetUrl,
                    signalDocument(signal),
                  ]),
                );
                for (const candidate of documents.values()) {
                  const saved = await tx.saveDocument(
                    normalizeDocument(owner, source, candidate, finishedAt),
                  );
                  execution[saved.change]++;
                  if (!execution.documentIds.includes(saved.documentId))
                    execution.documentIds.push(saved.documentId);
                }
              }
              return { execution, value: observation };
            }),
          );
        }),
    );
  }
  return {
    capabilities: () =>
      Effect.succeed(Object.values(registry).map((adapter) => adapter.quota)),
    observations: (owner: string, limit: number) =>
      attempt("emerging.observations", () =>
        store.emergingObservations(owner, limit),
      ),
    clusters: (owner: string) =>
      Effect.gen(function* () {
        const at = yield* now;
        const records = yield* attempt("emerging.signals", () =>
          store.emergingSignals(owner, 500),
        );
        return clusterSignals(records, at);
      }),
    run: (
      owner: string,
      input: EmergingRequest,
    ): Effect.Effect<EmergingResponse, OpportunityError> =>
      Effect.gen(function* () {
        if (input.consent !== true)
          return yield* Effect.fail(
            new OpportunityError({
              kind: "InvalidInput",
              message: "Owner consent required for emerging research",
            }),
          );
        const executions: ToolExecution[] = [];
        const observations: EmergingObservation[] = [];
        const signals: EmergingSignal[] = [];
        function run(provider: EmergingProvider, call: EmergingCall) {
          return Effect.map(execute(owner, provider, call), (result) => {
            executions.push(result.execution);
            if ("value" in result && result.value) {
              observations.push(result.value);
              if (result.value.result.kind === "signals")
                signals.push(...result.value.result.signals);
              return result.value;
            }
            return undefined;
          });
        }
        if (input.kind === "hackernews") {
          const feed = yield* run("hackernews", {
            kind: "hn-feed",
            feed: input.feed,
            limit: input.limit,
          });
          if (feed?.result.kind === "feed-ids") {
            for (const id of feed.result.ids) {
              yield* Effect.sleep(registry.hackernews.quota.minimumIntervalMs);
              const result = yield* run("hackernews", {
                kind: "hn-item",
                id,
                filter: input.filter,
              });
              if (!result) break;
            }
          }
        } else if (
          input.kind === "github-project" ||
          input.kind === "github-release"
        )
          yield* run("github", { kind: input.kind, project: input.project });
        else if (input.kind === "rss")
          yield* run("rss-discovery", {
            kind: "rss",
            url: input.url,
            limit: input.limit,
          });
        else if (input.kind === "context7")
          yield* run("context7", {
            kind: "context7",
            query: input.query,
            limit: input.limit,
            library: input.library,
            version: input.version,
          });
        else
          yield* run(input.kind, {
            kind: input.kind,
            query: input.query,
            limit: input.limit,
          });
        return {
          status: searchStatus(executions),
          executions,
          observations,
          signals,
        };
      }),
  };
});
export class EmergingResearch extends Context.Tag("@baymax/EmergingResearch")<
  EmergingResearch,
  Effect.Effect.Success<typeof makeEmerging>
>() {
  static readonly layer = Layer.effect(this, makeEmerging);
}
