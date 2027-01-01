import type { ObjectivePlan } from "@baymax/contracts/knowledge-opportunities";
import {
  LessonHandoff,
  type GapReason,
  type KnowledgePackage,
  type LessonAction,
  type RunDecision,
} from "@baymax/contracts/research-curation";
const action: Record<GapReason, LessonAction> = {
  "no-access": "seek-evidence",
  "no-match": "seek-evidence",
  "inadequate-support": "replan",
  conflict: "review-conflict",
  prerequisite: "learn-prerequisite",
  time: "shorten-session",
  level: "learn-prerequisite",
  "no-run": "replan",
  unparsed: "clarify",
  unassessed: "clarify",
  "no-check": "replan",
};
function remainder(plan: ObjectivePlan | undefined, decision?: RunDecision) {
  return {
    facetIds:
      plan?.facets
        .filter(
          (f) =>
            !decision?.delivery.facets.some(
              (d) => d.facetId === f.id && d.state === "supported",
            ),
        )
        .map((f) => f.id) ?? [],
    pendingClauseIds: plan?.pendingClauseIds ?? [],
  };
}
export function blockedLesson(
  runId: string,
  at: string,
  reason: GapReason,
  plan?: ObjectivePlan,
  decisions: readonly RunDecision[] = [],
  verified = false,
): LessonHandoff {
  const decision = decisions.find((d) => d.runId === runId);
  return LessonHandoff.parse({
    contractVersion: 2,
    runId,
    checkedAt: at,
    status: "blocked",
    reason,
    nextAction: action[reason],
    parentRemainder: remainder(plan),
    gaps:
      decision?.verdict.status !== "ready"
        ? (decision?.verdict.gaps ?? [])
        : [],
    sessionRuns: decisions.length
      ? decisions.map((d) => ({
          runId: d.runId,
          status: verified ? d.verdict.status : "blocked",
        }))
      : [{ runId, status: "blocked" }],
  });
}
export function publicLesson(
  runId: string,
  at: string,
  plan: ObjectivePlan | undefined,
  decisions: readonly RunDecision[],
): LessonHandoff {
  const d = decisions.find((x) => x.runId === runId);
  if (!d || d.verdict.status === "blocked")
    return blockedLesson(
      runId,
      at,
      d?.verdict.status === "blocked" ? d.verdict.reason : "unassessed",
      plan,
      decisions,
      true,
    );
  const allReady = decisions.every((x) => x.verdict.status === "ready");
  const sessionRuns = decisions.map((x) => ({
    runId: x.runId,
    status: x.verdict.status,
  }));
  const units = d.units.map((u) => ({
    id: u.id,
    runId: u.runId,
    contentRevision: u.contentRevision,
    questionId: u.check.questionId,
    facetIds: u.facetIds,
    minutes: u.minutes,
  }));
  const gaps = decisions
    .flatMap((x) => (x.verdict.status === "ready" ? [] : x.verdict.gaps))
    .slice(0, 32);
  const base = {
    contractVersion: 2 as const,
    runId,
    checkedAt: at,
    sessionRuns,
    units,
    gaps,
    parentRemainder: remainder(plan, d),
  };
  return LessonHandoff.parse(
    allReady
      ? { ...base, status: "ready" }
      : {
          ...base,
          status: "partial",
          narrowerOutcome:
            d.verdict.status === "partial"
              ? d.verdict.narrowerOutcome
              : (d.units[0]?.outcome ?? "Reviewed scoped outcome"),
        },
  );
}
/** Never expose partial/unreviewed candidate contents through binary v1. */
export function blockedProjection(value: KnowledgePackage): KnowledgePackage {
  return {
    ...value,
    quality: "blocked",
    sequence: [],
    estimatedMinutes: 0,
    learningIntentIds: [],
    learningObjectives: ["Reviewed learning session not ready"],
    targetConceptIds: [],
    prerequisiteConceptIds: [],
    assumedKnowledge: [],
    takeaways: [],
    misconceptions: [],
    decisions: [],
    openQuestions: [
      "The learning session requires additional review or evidence.",
    ],
    limitations: ["Learning handoff is incomplete or unavailable"],
  };
}
