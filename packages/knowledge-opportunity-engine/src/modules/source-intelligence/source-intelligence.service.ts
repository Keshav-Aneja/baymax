import { Context, Effect, Layer } from "effect";
import type {
  CandidateDecision,
  MonitoringDecision,
  SourceEvaluationInput,
} from "@baymax/contracts/knowledge-opportunities";
import { KnowledgeStore } from "../../ports/repository.ts";
import { OpportunityError } from "../../shared/errors.ts";
import { attempt, now } from "../../shared/operation.ts";
import {
  canTransition,
  discoverCandidates,
  evaluateSource,
} from "./source-intelligence.policy.ts";

const makeSourceIntelligence = Effect.gen(function* () {
  const store = yield* KnowledgeStore;
  const missing = (message: string) =>
    new OpportunityError({ kind: "NotFound", message });
  const invalid = (message: string) =>
    new OpportunityError({ kind: "InvalidInput", message });
  return {
    discover: (userId: string) =>
      Effect.gen(function* () {
        const at = yield* now;
        return yield* attempt("sources.discover", () =>
          store.transaction(async (store) => {
            for (const candidate of discoverCandidates(
              userId,
              await store.documents(userId, 500),
              at,
            ))
              await store.saveCandidate(candidate);
            return store.candidates(userId);
          }),
        );
      }),
    candidates: (userId: string) =>
      attempt("sources.candidates", () => store.candidates(userId)),
    evaluate: (userId: string, input: SourceEvaluationInput) =>
      Effect.gen(function* () {
        const at = yield* now;
        return yield* attempt("sources.evaluate", () =>
          store.transaction(async (store) => {
            if (!(await store.findSource(userId, input.sourceId)))
              throw missing("Source not found");
            const result = evaluateSource(
              input,
              await store.sourceDocuments(userId, input.sourceId, 100),
              await store.runs(userId, input.sourceId),
              at,
            );
            await store.saveSourceEvaluation(userId, result);
            return result;
          }),
        );
      }),
    evaluations: (userId: string) =>
      attempt("sources.evaluations", () => store.sourceEvaluations(userId)),
    monitor: (userId: string, input: MonitoringDecision) =>
      attempt("sources.monitor", () =>
        store.transaction(async (store) => {
          const source = await store.findSource(userId, input.sourceId);
          if (!source) throw missing("Source not found");
          if (
            source.definition.kind === "manual" ||
            source.definition.kind === "gateway"
          )
            throw invalid("Sources without sync cannot be monitored");
          await store.setMonitoring(userId, source.id, input.status);
          return { ...source, status: input.status };
        }),
      ),
    decide: (userId: string, input: CandidateDecision) =>
      attempt("sources.decide", () =>
        store.transaction(async (store) => {
          const candidate = (await store.candidates(userId)).find(
            (item) => item.id === input.candidateId,
          );
          if (!candidate) throw missing("Candidate not found");
          if (!canTransition(candidate.status, input.status))
            throw invalid("Invalid candidate lifecycle transition");
          const sourceId = candidate.sourceId ?? input.sourceId;
          if (
            input.sourceId &&
            candidate.sourceId &&
            input.sourceId !== candidate.sourceId
          )
            throw invalid("Candidate already has a linked source");
          if (input.status !== "rejected" || sourceId) {
            const source = sourceId
              ? await store.findSource(userId, sourceId)
              : undefined;
            if (
              !source ||
              source.definition.kind !== "rss" ||
              new URL(source.definition.endpoint).origin !== candidate.origin
            )
              throw invalid(
                "Register a feed from this origin before monitoring",
              );
            await store.setMonitoring(
              userId,
              source.id,
              input.status === "rejected" ? "paused" : input.status,
            );
          }
          const next = {
            ...candidate,
            status: input.status,
            ...(sourceId ? { sourceId } : {}),
          };
          await store.updateCandidate(next);
          return next;
        }),
      ),
  };
});
export class SourceIntelligence extends Context.Tag(
  "@baymax/SourceIntelligence",
)<SourceIntelligence, Effect.Effect.Success<typeof makeSourceIntelligence>>() {
  static readonly layer = Layer.effect(this, makeSourceIntelligence);
}
