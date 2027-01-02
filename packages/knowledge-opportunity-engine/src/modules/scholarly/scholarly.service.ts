import { randomUUID } from "node:crypto";
import { Context, Effect, Layer } from "effect";
import type {
  ScholarlyRequest,
  ScholarlyResponse,
  ScholarlyObservation,
  ScholarlyProvider,
  ScholarlyResult,
  ToolExecution,
  CitationEdge,
} from "@baymax/contracts/knowledge-opportunities";
import {
  ScholarlyRegistry,
  type ScholarlyCall,
} from "../../ports/scholarly.ts";
import { KnowledgeStore } from "../../ports/repository.ts";
import { ToolLedger } from "../../ports/research-gateway.ts";
import { attempt, now } from "../../shared/operation.ts";
import { OpportunityError } from "../../shared/errors.ts";
import { defineSource, normalizeDocument } from "../sources/source.policy.ts";
import { searchStatus } from "../research-gateway/gateway.policy.ts";
import { paperDocument } from "./paper.policy.ts";

const makeScholarly = Effect.gen(function* () {
  const registry = yield* ScholarlyRegistry;
  const ledger = yield* ToolLedger;
  const store = yield* KnowledgeStore;
  function execute(
    userId: string,
    provider: ScholarlyProvider,
    call: ScholarlyCall,
    bound: (result: ScholarlyResult) => ScholarlyResult = (result) => result,
  ) {
    return Effect.gen(function* () {
      const adapter = registry[provider];
      const startedAt = yield* now;
      const initial: ToolExecution = {
        id: randomUUID(),
        userId,
        provider,
        status: "reserved",
        startedAt,
        reserved: true,
        resultCount: 0,
        documentIds: [],
        inserted: 0,
        revised: 0,
        unchanged: 0,
      };
      const reservation = yield* attempt("scholarly.reserve", () =>
        ledger.reserve(initial, adapter.quota),
      );
      if (!reservation.reserved) return { execution: reservation };
      const work = Effect.gen(function* () {
        const result = yield* Effect.either(adapter.execute(call));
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
            } satisfies ToolExecution,
          };
        const observation: ScholarlyObservation = {
          executionId: reservation.id,
          provider,
          observedAt: finishedAt,
          result: bound(result.right),
        };
        const source =
          observation.result.kind === "papers" &&
          (provider === "openalex" || provider === "crossref")
            ? yield* attempt("scholarly.source", () =>
                store.registerSource(
                  userId,
                  defineSource(
                    userId,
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
        return yield* attempt("scholarly.ingest", () =>
          store.transaction(async (tx) => {
            await tx.saveScholarlyObservation(userId, observation);
            const content = observation.result;
            const execution: ToolExecution = {
              ...reservation,
              status: "succeeded",
              finishedAt,
              resultCount:
                content.kind === "papers"
                  ? content.papers.length
                  : content.kind === "citations"
                    ? content.edges.length
                    : content.kind === "status"
                      ? content.record.findings.length
                      : content.record.locations.length,
            };
            if (content.kind === "papers" && source)
              for (const paper of content.papers) {
                const saved = await tx.saveDocument(
                  normalizeDocument(
                    userId,
                    source,
                    paperDocument(paper),
                    finishedAt,
                  ),
                );
                execution[saved.change]++;
                if (!execution.documentIds.includes(saved.documentId))
                  execution.documentIds.push(saved.documentId);
              }
            return { execution, observation };
          }),
        );
      }).pipe(
        Effect.catchAll(() =>
          Effect.map(now, (finishedAt) => ({
            execution: {
              ...reservation,
              status: "failed",
              reason: "storage",
              finishedAt,
            } satisfies ToolExecution,
          })),
        ),
        Effect.onInterrupt(() =>
          Effect.flatMap(now, (finishedAt) =>
            attempt("scholarly.interrupted", () =>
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
      const outcome = yield* work;
      yield* attempt("scholarly.finish", () =>
        ledger.finish(outcome.execution),
      );
      return outcome;
    });
  }
  return {
    capabilities: () =>
      Effect.succeed(Object.values(registry).map((adapter) => adapter.quota)),
    observations: (userId: string, limit: number) =>
      attempt("scholarly.observations", () =>
        store.scholarlyObservations(userId, limit),
      ),
    run: (
      userId: string,
      input: ScholarlyRequest,
    ): Effect.Effect<ScholarlyResponse, OpportunityError> =>
      Effect.gen(function* () {
        if (input.consent !== true)
          return yield* Effect.fail(
            new OpportunityError({
              kind: "InvalidInput",
              message: "Explicit scholarly query consent required",
            }),
          );
        if (
          input.kind === "resolve" &&
          input.provider === "crossref" &&
          (!input.identity.doi || input.identity.openAlexId)
        )
          return yield* Effect.fail(
            new OpportunityError({
              kind: "InvalidInput",
              message: "Crossref requires a DOI",
            }),
          );
        const executions: ToolExecution[] = [];
        const observations: ScholarlyObservation[] = [];
        const nodes = new Set<string>();
        const edges = new Map<string, CitationEdge>();
        let truncated = false;
        function run(
          provider: ScholarlyProvider,
          call: ScholarlyCall,
          bound?: (result: ScholarlyResult) => ScholarlyResult,
        ) {
          return Effect.map(
            execute(userId, provider, call, bound),
            (result) => {
              executions.push(result.execution);
              if ("observation" in result && result.observation)
                observations.push(result.observation);
              return "observation" in result ? result.observation : undefined;
            },
          );
        }
        if (input.kind === "discover")
          yield* run("openalex", {
            kind: "discover",
            query: input.query,
            limit: input.limit,
          });
        else if (input.kind === "resolve")
          yield* run(input.provider, {
            kind: "resolve",
            identity: input.identity,
          });
        else if (input.kind === "status")
          yield* run("crossref", { kind: "status", doi: input.doi });
        else if (input.kind === "access")
          yield* run("unpaywall", { kind: "access", doi: input.doi });
        else {
          nodes.add(input.doi);
          const queue = [{ doi: input.doi, depth: 0 }];
          while (queue.length > 0 && executions.length < input.maxCalls) {
            const next = queue.shift();
            if (!next) break;
            if (next.depth >= input.maxDepth) {
              truncated = true;
              continue;
            }
            if (executions.length)
              yield* Effect.sleep(
                registry.opencitations.quota.minimumIntervalMs,
              );
            const observation = yield* run(
              "opencitations",
              { kind: "citations", doi: next.doi, direction: input.direction },
              (result) => {
                if (result.kind !== "citations") return result;
                const allowed = new Set(nodes);
                const accepted: CitationEdge[] = [];
                if (result.edges.length === 50) truncated = true;
                for (const edge of result.edges) {
                  const neighbor =
                    input.direction === "references" ? edge.cited : edge.citing;
                  if (
                    !allowed.has(neighbor) &&
                    allowed.size >= input.maxNodes
                  ) {
                    truncated = true;
                    continue;
                  }
                  if (edges.size + accepted.length >= 100) {
                    truncated = true;
                    continue;
                  }
                  allowed.add(neighbor);
                  accepted.push(edge);
                }
                return { ...result, edges: accepted };
              },
            );
            if (observation?.result.kind !== "citations") {
              truncated = true;
              break;
            }
            if (observation.result.edges.length === 50) truncated = true;
            for (const edge of observation.result.edges) {
              const neighbor =
                input.direction === "references" ? edge.cited : edge.citing;
              if (!nodes.has(neighbor)) {
                if (nodes.size >= input.maxNodes) {
                  truncated = true;
                  continue;
                }
                nodes.add(neighbor);
                if (next.depth + 1 < input.maxDepth)
                  queue.push({ doi: neighbor, depth: next.depth + 1 });
              }
              const id = edge.citing + "|" + edge.cited;
              if (edges.size >= 100 && !edges.has(id)) {
                truncated = true;
                continue;
              }
              edges.set(id, edge);
            }
          }
          truncated ||= queue.length > 0;
        }
        return {
          status: searchStatus(executions),
          executions,
          observations,
          discoveredNodes: [...nodes],
          edges: [...edges.values()],
          truncated,
        };
      }),
  };
});
export class ScholarlyResearch extends Context.Tag("@baymax/ScholarlyResearch")<
  ScholarlyResearch,
  Effect.Effect.Success<typeof makeScholarly>
>() {
  static readonly layer = Layer.effect(this, makeScholarly);
}
