import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import type {
  LearningOffer,
  NextRequest,
  SessionEvent,
  SessionSnapshot,
} from "@baymax/contracts/learning-sessions";
import type { ValidatedUnit } from "../../shared/unit.policy.ts";
import { key, normalize } from "../../shared/identity.policy.ts";
import { permitted } from "../materials/material.policy.ts";
export const recommendationVersion = "next-reviewed-unit-v1";
const order = { introductory: 0, intermediate: 1, technical: 2, advanced: 3 };
export const objectiveKey = (u: ValidatedUnit) =>
  key("learning-outcome", [
    u.material.material.conceptId,
    normalize(u.outcome),
  ]);
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function recommend(
  units: readonly ValidatedUnit[],
  context: LearnerContext,
  sessions: readonly SessionSnapshot[],
  events: readonly SessionEvent[],
  request: NextRequest,
  at: string,
): { offer: LearningOffer; unit?: ValidatedUnit; reasonCode?: string } {
  const budget = Math.min(
    request.maxMinutes,
    context.effective.learningBudgetMinutes ?? request.maxMinutes,
  );
  const active = new Set(
    context.effective.goals
      .filter((g) => g.status === "active")
      .map((g) => g.topicId),
  );
  const activeDependencies = new Set(
    units
      .filter((u) => u.goalTopicIds.some((id) => active.has(id)))
      .flatMap((u) => u.material.material.requiredConceptIds),
  );
  const current = Date.parse(at),
    recent = current - 86400000;
  const completedByGoal = new Map<string, number>();
  for (const session of sessions) {
    const seen = new Set<string>();
    let conceptId: string | undefined = session.conceptId;
    const answered = events.filter(
      (e) =>
        e.sessionId === session.id &&
        (e.kind === "completed" || e.kind === "result"),
    );
    const last = Math.max(...answered.map((e) => Date.parse(e.recordedAt)), 0);
    while (conceptId && !seen.has(conceptId)) {
      seen.add(conceptId);
      if (active.has(conceptId) && last > 0)
        completedByGoal.set(
          conceptId,
          Math.max(last, completedByGoal.get(conceptId) ?? 0),
        );
      conceptId = context.topics.find((t) => t.id === conceptId)?.parentId;
    }
  }
  const latestGoalService = Math.max(0, ...completedByGoal.values());
  const candidates = units.flatMap((u) => {
    const material = u.material.material;
    const concept = material.conceptId;
    if (
      u.minutes > budget ||
      !permitted(context, concept) ||
      u.profileVersion !== context.profile.version
    )
      return [];
    const state = context.effective.knowledge.find(
      (k) => k.conceptId === concept,
    );
    const due = Boolean(
      state && Date.parse(state.nextReviewAt) <= Date.parse(at),
    );
    const wrong = Boolean(state?.misconceptions.some((m) => m.active));
    if (
      state?.level === "mastered" &&
      !due &&
      request.preference !== "challenge"
    )
      return [];
    const key = objectiveKey(u),
      history = sessions.filter((s) => s.objectiveKey === key);
    const matchingEvents = events.filter((e) =>
      history.some((s) => s.id === e.sessionId),
    );
    const completed = matchingEvents.filter(
      (e) => e.kind === "completed" || e.kind === "result",
    );
    const equivalentRecent = completed.some(
      (e) =>
        Date.parse(e.recordedAt) >= recent &&
        history.some(
          (s) =>
            s.id === e.sessionId &&
            (s.materialId !== material.id ||
              s.materialRevision === material.revision),
        ),
    );
    if (equivalentRecent && !due && !wrong && !request.preference) return [];
    if (
      wrong &&
      completed.some(
        (e) =>
          e.kind === "result" &&
          history.some(
            (s) => s.id === e.sessionId && s.questionId === u.question.id,
          ),
      )
    )
      return [];
    const recentFeedback = [...matchingEvents]
      .filter((e) => e.kind === "feedback")
      .sort(
        (a, b) =>
          b.recordedAt.localeCompare(a.recordedAt) || compare(a.id, b.id),
      )[0];
    const prior = recentFeedback
      ? history.find((s) => s.id === recentFeedback.sessionId)
      : undefined;
    if (recentFeedback?.kind === "feedback" && prior) {
      if (
        recentFeedback.value === "too_advanced" &&
        order[material.level] >= order[prior.level]
      )
        return [];
      if (
        recentFeedback.value === "too_basic" &&
        order[material.level] <= order[prior.level]
      )
        return [];
      if (recentFeedback.value === "too_long" && u.minutes >= prior.minutes)
        return [];
      if (
        ["unclear_evidence", "not_relevant"].includes(recentFeedback.value) &&
        material.id === prior.materialId &&
        material.revision === prior.materialRevision
      )
        return [];
    }
    if (
      request.preference === "alternate" &&
      completed.some((e) =>
        history.some(
          (s) => s.id === e.sessionId && s.materialId === material.id,
        ),
      )
    )
      return [];
    const goal =
      u.goalTopicIds.some((id) => active.has(id)) || active.has(concept);
    const goalIds = [...new Set([...u.goalTopicIds, concept])].filter((id) =>
      active.has(id),
    );
    const goalLast = Math.max(
      0,
      ...goalIds.map((id) => completedByGoal.get(id) ?? 0),
    );
    const waitingSince = Math.max(Date.parse(u.createdAt), goalLast);
    const starved =
      goal &&
      active.size > 1 &&
      latestGoalService >= recent &&
      current - waitingSince >= 2 * 86400000;
    const bridge =
      wrong ||
      due ||
      (activeDependencies.has(concept) && (due || state?.level !== "mastered"));
    const challenge =
      material.level === "technical" ||
      material.level === "advanced" ||
      state?.level === "familiar";
    const continuation =
      goal &&
      sessions.some((s) => s.conceptId === concept && s.objectiveKey !== key);
    if (
      u.origin === "exploration" &&
      context.effective.explorationBudget.percent <= 0
    )
      return [];
    const tier =
      (request.preference === "bridge" && bridge) ||
      (request.preference === "challenge" && challenge)
        ? 0
        : bridge
          ? 1
          : starved
            ? 1.5
            : continuation
              ? 2
              : goal
                ? 3
                : 4;
    const why =
      tier === 0
        ? request.preference === "bridge"
          ? "Requested preparation bridge"
          : "Requested challenge"
        : tier === 1
          ? "A prerequisite or misconception needs attention"
          : tier === 1.5
            ? "A ready goal has been waiting while another was served"
            : tier === 2
              ? "Continue the active learning objective"
              : tier === 3
                ? "Supports an active learning goal"
                : "A current, reviewed related learning opportunity";
    const desired = context.effective.content.depth?.value;
    const fit = desired === material.level ? 2 : 1;
    const newCriteria = u.criterionIds.filter(
      (id) =>
        !history.some(
          (s) =>
            s.criterionIds.includes(id) &&
            events.some((e) => e.sessionId === s.id && e.kind === "result"),
        ),
    ).length;
    return [
      {
        unit: u,
        key,
        tier,
        why,
        reasonCode:
          tier === 0
            ? "requested"
            : tier === 1
              ? "review-or-bridge"
              : tier === 1.5
                ? "starvation"
                : tier === 2
                  ? "continuation"
                  : tier === 3
                    ? "active-goal"
                    : "related",
        waitingSince,
        gain: (due ? u.criterionIds.length : newCriteria) / u.minutes,
        fit,
      },
    ];
  });
  candidates.sort(
    (a, b) =>
      a.tier - b.tier ||
      b.gain - a.gain ||
      b.fit - a.fit ||
      a.waitingSince - b.waitingSince ||
      compare(a.key, b.key),
  );
  const first = candidates[0];
  if (!first)
    return {
      offer: {
        kind: "unavailable",
        reason: units.some((u) => u.minutes > budget)
          ? "No reviewed whole unit fits the available time"
          : "No fresh reviewed learning unit matches this learner",
        nextAction: units.some((u) => u.minutes > budget)
          ? "shorten-session"
          : context.effective.knowledge.some((k) =>
                k.misconceptions.some((m) => m.active),
              )
            ? "learn-prerequisite"
            : "replan",
      },
    };
  return {
    unit: first.unit,
    reasonCode: first.reasonCode,
    offer: {
      kind: "offer",
      runId: first.unit.runId,
      unitId: first.unit.unitId,
      outcome: first.unit.outcome,
      why: first.why,
      minutes: first.unit.minutes,
      scope: first.unit.scope,
      remaining: first.unit.remainingFacetIds,
    },
  };
}
