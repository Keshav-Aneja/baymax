import { Context, Effect, Layer } from "effect";
import type {
  Document,
  ExplorationRequest,
  HypothesisFeedback,
} from "@baymax/contracts/knowledge-opportunities";
import { KnowledgeStore } from "../../ports/repository.ts";
import { LearnerReader } from "../../ports/learner-context.ts";
import { attempt, now } from "../../shared/operation.ts";
import { OpportunityError } from "../../shared/errors.ts";
import { documentAllowed } from "../../shared/eligibility.policy.ts";
import { blockedTopic } from "../learning-planner/learning-graph.policy.ts";
import {
  proposeExploration,
  explorationAllocation,
} from "./exploration.policy.ts";

const makeExploration = Effect.gen(function* () {
  const store = yield* KnowledgeStore;
  const learner = yield* LearnerReader;
  return {
    generate: (userId: string, input: ExplorationRequest) =>
      Effect.gen(function* () {
        const context = yield* learner.read(userId);
        const at = yield* now;
        return yield* attempt("exploration.generate", () =>
          store.transaction(async (store) => {
            const docs: Document[] = [];
            for (const doc of await store.documents(userId, 500)) {
              if (
                documentAllowed(
                  context,
                  doc,
                  await store.sourceNames(userId, doc.id),
                )
              )
                docs.push(doc);
            }
            const history = await store.hypotheses(userId);
            for (const item of proposeExploration(
              context,
              input,
              docs,
              history,
              at,
            ))
              await store.saveHypothesis(item);
            const allocation = explorationAllocation(context, input);
            let minutes = allocation.minutes;
            return (await store.hypotheses(userId))
              .filter(
                (h) =>
                  h.editionDate === at.slice(0, 10) &&
                  h.status === "proposed" &&
                  !context.profile.exploration.some(
                    (feedback) =>
                      feedback.topicId === h.targetTopicId &&
                      feedback.rating === "not-interesting",
                  ) &&
                  ((h.kind !== "adjacent" && h.kind !== "cross-domain") ||
                    context.effective.exploration.some(
                      (candidate) =>
                        candidate.anchorTopicId === h.anchorTopicId &&
                        candidate.topicId === h.targetTopicId,
                    )) &&
                  (!h.anchorTopicId ||
                    !blockedTopic(context, h.anchorTopicId)) &&
                  (!h.targetTopicId ||
                    !blockedTopic(context, h.targetTopicId)) &&
                  h.documents.every((ref) =>
                    docs.some(
                      (doc) =>
                        doc.id === ref.documentId &&
                        doc.version === ref.documentVersion,
                    ),
                  ),
              )
              .filter((h) => {
                if (h.estimatedMinutes > minutes) return false;
                minutes -= h.estimatedMinutes;
                return true;
              })
              .slice(0, allocation.slots);
          }),
        );
      }),
    history: (userId: string) =>
      attempt("exploration.history", () => store.hypotheses(userId)),
    feedback: (userId: string, input: HypothesisFeedback) =>
      Effect.gen(function* () {
        const at = yield* now;
        return yield* attempt("exploration.feedback", () =>
          store.transaction(async (store) => {
            const item = await store.findHypothesis(userId, input.hypothesisId);
            if (!item)
              throw new OpportunityError({
                kind: "NotFound",
                message: "Hypothesis not found",
              });
            const updated = { ...item, status: input.rating, feedbackAt: at };
            await store.updateHypothesis(updated);
            return updated;
          }),
        );
      }),
  };
});
export class Exploration extends Context.Tag("@baymax/KnowledgeExploration")<
  Exploration,
  Effect.Effect.Success<typeof makeExploration>
>() {
  static readonly layer = Layer.effect(this, makeExploration);
}
