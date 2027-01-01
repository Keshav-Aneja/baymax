import { createHash } from "node:crypto";
import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import type {
  LearningIntent,
  LearningMode,
  LearningPlan,
  LearningPlanRequest,
  Prerequisite,
} from "@baymax/contracts/knowledge-opportunities";
import {
  blockedTopic,
  prerequisiteOrder,
  topicWithin,
} from "./learning-graph.policy.ts";

interface Objective {
  topicId: string;
  objective: string;
  mode: LearningMode;
  reason: string;
  evidenceIds: string[];
}

const stableId = (prefix: string, value: unknown) =>
  prefix +
  "-" +
  createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 32);
function mode(value: string): LearningMode {
  switch (value) {
    case "awareness":
      return "awareness";
    case "practical":
    case "temporary":
      return "practical";
    case "exploration":
      return "exploration";
    default:
      return "mastery";
  }
}
function label(context: LearnerContext, id: string): string {
  return context.topics.find((topic) => topic.id === id)?.label ?? id;
}
function objectives(context: LearnerContext): Objective[] {
  const effective = context.effective;
  const result: Objective[] = [];
  for (const id of effective.focusPriorities) {
    result.push({
      topicId: id,
      mode: "practical",
      objective: "Advance current focus: " + label(context, id),
      reason: "Current focus priority",
      evidenceIds: effective.context
        .filter((c) => c.topicId === id)
        .flatMap((c) => c.evidenceIds),
    });
  }
  for (const goal of effective.goals) {
    result.push({
      topicId: goal.topicId,
      mode: mode(goal.mode),
      objective: goal.objective,
      reason: "Explicit learning goal",
      evidenceIds: goal.evidenceIds,
    });
  }
  for (const gap of effective.knowledgeGaps) {
    const review =
      gap.reason === "recall-due" || gap.reason === "review-misconception";
    result.push({
      topicId: gap.conceptId,
      mode: review ? "revision" : "mastery",
      objective:
        (review ? "Review " : "Understand ") + label(context, gap.conceptId),
      reason: "Knowledge gap: " + gap.reason,
      evidenceIds: gap.evidenceIds,
    });
  }
  const priorities = { high: 0, normal: 1, low: 2 };
  for (const interest of [...effective.interests].sort(
    (a, b) =>
      priorities[a.priority] - priorities[b.priority] ||
      a.topicId.localeCompare(b.topicId),
  )) {
    result.push({
      topicId: interest.topicId,
      mode: mode(interest.mode),
      objective: "Build understanding of " + label(context, interest.topicId),
      reason: "Active learner interest",
      evidenceIds: interest.evidenceIds,
    });
  }
  return result.filter(
    (item, index, all) =>
      !blockedTopic(context, item.topicId) &&
      all.findIndex((other) => other.topicId === item.topicId) === index,
  );
}

function makeIntent(
  context: LearnerContext,
  objective: Objective,
  target: string,
  prerequisites: string[],
  minutes: number,
): LearningIntent {
  const topicLabel = label(context, target);
  const known = context.effective.knowledge
    .filter(
      (k) =>
        k.level === "mastered" &&
        (topicWithin(context, k.conceptId, objective.topicId) ||
          prerequisites.includes(k.conceptId)),
    )
    .map((k) => k.conceptId);
  const targetIds = context.topics.some(
    (t) => t.id === target && t.kind === "concept",
  )
    ? [target]
    : [];
  const detail =
    objective.topicId === target
      ? objective.objective
      : objective.objective + " — focus on " + topicLabel;
  const value: Omit<LearningIntent, "id"> = {
    userId: context.profile.userId,
    profileVersion: context.profile.version,
    mode: objective.mode,
    objective: detail.slice(0, 1500),
    topicIds: [...new Set([objective.topicId, target])],
    prerequisiteConceptIds: prerequisites,
    knownConceptIds: known.filter((id) => !targetIds.includes(id)),
    targetConceptIds: targetIds,
    researchQuestions:
      objective.mode === "revision"
        ? [
            "What can the learner recall about " +
              topicLabel +
              " without assistance?",
            "Which misconception or gap needs correction?",
          ]
        : [
            "What are the core principles of " + topicLabel + "?",
            "Which example or primary evidence advances this objective: " +
              objective.objective +
              "?",
          ],
    query: (topicLabel + " " + objective.objective).slice(0, 500),
    difficulty: context.effective.content.depth?.value ?? "intermediate",
    estimatedMinutes: minutes,
    reason: objective.reason,
    evidenceIds: [...new Set(objective.evidenceIds)],
  };
  return { id: stableId("intent", value), ...value };
}
export function planLearning(
  context: LearnerContext,
  request: LearningPlanRequest,
  edges: readonly Prerequisite[],
  at: string,
): LearningPlan {
  const budgetMinutes = Math.min(
    request.maxMinutes ?? 180,
    context.effective.learningBudgetMinutes ?? request.maxMinutes ?? 15,
  );
  const intents: LearningIntent[] = [],
    deferred: LearningPlan["deferred"] = [];
  const mastered = new Set(
    context.effective.knowledge
      .filter((k) => k.level === "mastered")
      .map((k) => k.conceptId),
  );
  const planned = new Set<string>();
  let remaining = budgetMinutes;
  function add(
    item: Objective,
    target: string,
    requirements: string[],
  ): boolean {
    if (planned.has(target)) return true;
    if (remaining === 0 || intents.length >= request.maxIntents) return false;
    const minutes = Math.min(
      remaining,
      item.mode === "revision" || item.mode === "awareness" ? 3 : 6,
    );
    intents.push(makeIntent(context, item, target, requirements, minutes));
    planned.add(target);
    remaining -= minutes;
    return true;
  }
  for (const item of objectives(context)) {
    const gap = context.effective.knowledgeGaps.find(
      (g) =>
        topicWithin(context, g.conceptId, item.topicId) &&
        !mastered.has(g.conceptId),
    );
    const target = gap?.conceptId ?? item.topicId;
    if (planned.has(target)) continue;
    const requirements = prerequisiteOrder(edges, target);
    if (requirements.some((id) => blockedTopic(context, id))) {
      deferred.push({ topicId: item.topicId, reason: "blocked-prerequisite" });
      continue;
    }
    if (
      requirements.some(
        (id) => !context.topics.some((topic) => topic.id === id),
      )
    ) {
      deferred.push({ topicId: item.topicId, reason: "unmet-prerequisite" });
      continue;
    }
    let unresolved = false;
    for (const prerequisite of requirements) {
      if (mastered.has(prerequisite) || planned.has(prerequisite)) continue;
      const prerequisiteItem: Objective = {
        topicId: prerequisite,
        objective: "Establish prerequisite: " + label(context, prerequisite),
        mode: "mastery",
        reason: "Owner-confirmed prerequisite for " + label(context, target),
        evidenceIds: item.evidenceIds,
      };
      if (
        !add(
          prerequisiteItem,
          prerequisite,
          prerequisiteOrder(edges, prerequisite),
        )
      ) {
        unresolved = true;
        break;
      }
    }
    if (unresolved) {
      deferred.push({ topicId: item.topicId, reason: "unmet-prerequisite" });
      continue;
    }
    if (!add(item, target, requirements))
      deferred.push({ topicId: item.topicId, reason: "budget" });
  }
  const value = {
    userId: context.profile.userId,
    profileVersion: context.profile.version,
    budgetMinutes,
    intents,
    deferred,
  };
  return { id: stableId("plan", value), createdAt: at, ...value };
}
