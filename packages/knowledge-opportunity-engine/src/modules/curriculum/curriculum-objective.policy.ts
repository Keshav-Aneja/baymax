import {
  ObjectivePlan,
  LearningPlan,
  type LearningIntent,
} from "@baymax/contracts/knowledge-opportunities";
import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import type { CurriculumDraft } from "@baymax/contracts/knowledge-opportunities/curriculum";
import { objectiveKey } from "../learning-planner/objective-identity.policy.ts";
import { blockedTopic } from "../learning-planner/learning-graph.policy.ts";
import { includesPhrase } from "../../shared/eligibility.policy.ts";

export function bindStudyDay(
  userId: string,
  draft: CurriculumDraft,
  context: LearnerContext,
  at: string,
  ordinal: number,
) {
  const day = draft.studyDays.find(
    (candidate) => candidate.ordinal === ordinal,
  );
  if (!day) throw new Error("Study day is missing");
  const minutes = day.activities.reduce(
    (total, activity) => total + activity.minutes,
    0,
  );
  const scopedTopics = context.topics
    .filter((topic) => !blockedTopic(context, topic.id))
    .filter((topic) =>
      [topic.label, ...topic.aliases].some((label) =>
        includesPhrase(day.promise + " " + day.concepts.join(" "), label),
      ),
    )
    .map((topic) => topic.id)
    .slice(0, 20);
  const scope = [
    userId,
    draft.curriculumId,
    draft.id,
    day.ordinal,
    draft.profileVersion,
  ];
  const intentId = objectiveKey("intent", scope);
  const clauseId = objectiveKey("clause", [
    day.promise,
    day.ordinal,
    draft.curriculumId,
  ]);
  const facetId = objectiveKey("facet", [day.completionCriterion, clauseId]);
  const target = day.concepts[0];
  if (!target) throw new Error("Study day has no concept");
  const objective = ObjectivePlan.parse({
    objectiveId: objectiveKey("objective", scope),
    intentId,
    planVersion: objectiveKey("objective-plan", scope),
    policyVersion: "curriculum-objective-v1",
    profileVersion: context.profile.version,
    mode: "practical",
    learnerDepth: context.effective.content.depth?.value ?? "unknown",
    priorEvidenceIds: [],
    clauses: [{ id: clauseId, text: day.promise, source: "goal" }],
    facets: [
      {
        id: facetId,
        outcome: day.promise,
        role: "application",
        priority: "essential",
        clauseIds: [clauseId],
        criteria: [
          {
            id: objectiveKey("criterion", [facetId, day.completionCriterion]),
            requirement: day.completionCriterion,
            subject: target,
            relation: "applies",
            ...(day.concepts[1] ? { object: day.concepts[1] } : {}),
            conditions: [],
            evidenceKind: "worked-example",
          },
        ],
        afterFacetIds: [],
        confirmedPrerequisiteConceptIds: [],
        targetConceptIds: scopedTopics,
      },
    ],
    sessionFacetIds: [facetId],
    pendingClauseIds: [],
    minutes,
    planningState: "assessable",
  });
  const intent: LearningIntent = {
    id: intentId,
    userId,
    profileVersion: context.profile.version,
    mode: "practical",
    objective: day.promise,
    // Empty-profile curricula still bind private objectives. They do not become
    // eligible for legacy topic discovery until the owner establishes topics.
    topicIds: scopedTopics.length
      ? scopedTopics
      : [objectiveKey("curriculum-scope", [draft.curriculumId])],
    prerequisiteConceptIds: [],
    knownConceptIds: [],
    targetConceptIds: scopedTopics,
    researchQuestions: [day.completionCriterion],
    query: day.concepts.join(" ").slice(0, 500),
    difficulty: context.effective.content.depth?.value ?? "intermediate",
    estimatedMinutes: minutes,
    reason: "Explicit confirmed curriculum study day",
    evidenceIds: [],
  };
  const plan = LearningPlan.parse({
    id: objectiveKey("plan", scope),
    userId,
    profileVersion: context.profile.version,
    createdAt: at,
    budgetMinutes: minutes,
    intents: [intent],
    deferred: [],
  });
  return {
    plan,
    objective,
    binding: {
      day: day.day,
      ordinal: day.ordinal,
      learningPlanId: plan.id,
      intentId,
      objective,
    },
  };
}
