import { createHash } from "node:crypto";
import { Context, Effect, Layer, Option } from "effect";
import type {
  RankRequest,
  RankingBatch,
  ResearchRun,
} from "@baymax/contracts/research-curation";
import { ResearchLearningTreatment } from "../../ports/learning-treatment.ts";
import {
  learningFeatures,
  learningPolicyVersion,
} from "@baymax/contracts/learning-engine/treatment";
import { ResearchError } from "../../shared/errors.ts";
import { ResearchInputs } from "../../ports/research-input.ts";
import { ResearchStore } from "../../ports/repository.ts";
import { attempt, now } from "../../shared/operation.ts";
import { emptyBudget, rankCandidates } from "./ranking.policy.ts";

const id = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 32);
const makeRanking = Effect.gen(function* () {
  const treatment = Option.getOrElse(
    yield* Effect.serviceOption(ResearchLearningTreatment),
    () => "legacy" as const,
  );
  const policyVersion = learningPolicyVersion(treatment);
  const inputs = yield* ResearchInputs;
  const repository = yield* ResearchStore;
  return {
    rank: (userId: string, request: RankRequest, sessionKey?: string) =>
      Effect.gen(function* () {
        const input = yield* inputs.read(userId);
        const at = yield* now;
        const batchId =
          "rank-" +
          (sessionKey
            ? id([userId, "orchestration", sessionKey])
            : id([
                userId,
                input.context.profile.version,
                input.context.effective,
                request,
                policyVersion,
                at.slice(0, 10),
                input.opportunities
                  .map((opportunity) => ({
                    id: opportunity.id,
                    updatedAt: opportunity.updatedAt,
                    status: opportunity.status,
                    candidates: opportunity.candidates,
                  }))
                  .sort((a, b) => a.id.localeCompare(b.id)),
                [...input.eligibleIds].sort(),
                input.prerequisites,
                input.evaluations,
              ]));
        return yield* attempt("research.rank", () =>
          repository.transaction(async (store) => {
            const previous = await store.findBatch(userId, batchId);
            if (previous) {
              if (previous.batch.policyVersion !== policyVersion)
                throw new ResearchError({
                  kind: "Conflict",
                  message: "Session is pinned to another research treatment",
                });
              return previous;
            }
            const { decisions, allocatedBudget } = rankCandidates(
              input,
              request,
              new Set(await store.activeOpportunityIds(userId)),
              at,
              treatment,
            );
            const batch: RankingBatch = {
              id: batchId,
              userId,
              profileVersion: input.context.profile.version,
              policyVersion,
              rankedAt: at,
              request,
              decisions,
              allocatedBudget,
            };
            const byId = new Map(
              input.opportunities.map((opportunity) => [
                opportunity.id,
                opportunity,
              ]),
            );
            const runs: ResearchRun[] = [];
            for (const decision of decisions) {
              const opportunity = byId.get(decision.opportunityId);
              if (
                decision.decision !== "research" ||
                !decision.reservedBudget ||
                !opportunity
              )
                continue;
              runs.push({
                id: "run-" + id([batchId, opportunity.id]),
                userId,
                rankingBatchId: batchId,
                profileVersion: batch.profileVersion,
                opportunity,
                status: "pending",
                depth: decision.researchDepth,
                budget: decision.reservedBudget,
                usage: { ...emptyBudget },
                createdAt: at,
                updatedAt: at,
              });
            }
            await store.saveBatch(batch, runs);
            if (learningFeatures(treatment).objectivePlans)
              for (const run of runs) {
                const intentId = run.opportunity.learningIntentId;
                const plan = input.objectivePlans?.find(
                  (x) =>
                    x.intentId === intentId &&
                    x.profileVersion === run.profileVersion,
                );
                if (plan) {
                  await store.bindRunObjective(userId, run.id, plan);
                  if (learningFeatures(treatment).targeted)
                    await store.saveSearchGroups(
                      userId,
                      run.id,
                      input.searchGroups?.filter(
                        (g) => g.planVersion === plan.planVersion,
                      ) ?? [],
                    );
                } else if (run.opportunity.origin === "learning_plan")
                  throw new ResearchError({
                    kind: "Conflict",
                    message: "Learning run lacks its immutable objective plan",
                  });
              }
            return { batch, runs };
          }),
        );
      }),
    batches: (userId: string) =>
      attempt("research.rankings", () => repository.batches(userId)),
  };
});
export class CandidateRanking extends Context.Tag("@baymax/CandidateRanking")<
  CandidateRanking,
  Effect.Effect.Success<typeof makeRanking>
>() {
  static readonly layer = Layer.effect(this, makeRanking);
}
