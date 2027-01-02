import {
  ProgressionDecision,
  ProgressionInput,
  type EligibleCurriculumActivity,
  type ProgressionEvidenceKind,
  type ProgressionOutcome,
  type ReviewedCurriculumAttempt,
} from "@baymax/contracts/learning-sessions/progression";
import { key } from "../../shared/identity.policy.ts";

export const progressionVersion = "curriculum-progression-v1";
const evidenceOrder: Record<ProgressionEvidenceKind, number> = {
  formative: 0,
  transfer: 1,
  "delayed-recall": 2,
};
const sixDaysMs = 6 * 24 * 60 * 60 * 1000;
const sorted = (ids: readonly string[]) => [...new Set(ids)].sort();

function validGraph(input: ProgressionInput) {
  const { outcomes, currentOutcomeId, eligibleActivities } = input.snapshot;
  const byId = new Map(outcomes.map((outcome) => [outcome.id, outcome]));
  if (
    byId.size !== outcomes.length ||
    (currentOutcomeId !== undefined && !byId.has(currentOutcomeId)) ||
    new Set(eligibleActivities.map((item) => item.id)).size !==
      eligibleActivities.length
  )
    return false;
  for (const outcome of outcomes) {
    if (
      new Set(outcome.criteria.map((criterion) => criterion.id)).size !==
        outcome.criteria.length ||
      new Set(outcome.prerequisites).size !== outcome.prerequisites.length ||
      outcome.prerequisites.some((id) => !byId.has(id))
    )
      return false;
  }
  const visited = new Set<string>();
  const visiting = new Set<string>();
  const visit = (id: string): boolean => {
    if (visited.has(id)) return true;
    if (visiting.has(id)) return false;
    visiting.add(id);
    const outcome = byId.get(id);
    if (!outcome || !outcome.prerequisites.every(visit)) return false;
    visiting.delete(id);
    visited.add(id);
    return true;
  };
  return (
    outcomes.every((outcome) => visit(outcome.id)) &&
    eligibleActivities.every((item) => {
      const outcome = byId.get(item.outcomeId);
      return (
        outcome &&
        new Set(item.criterionIds).size === item.criterionIds.length &&
        (item.prerequisiteCriterionIds ?? []).every((id) =>
          outcome.criteria.some((criterion) => criterion.id === id),
        ) &&
        item.criterionIds.every((id) =>
          outcome.criteria.some((criterion) => criterion.id === id),
        )
      );
    })
  );
}

/** Carry evidence only if a current mapping accepts precisely the old meaning. */
function eligibleAttempt(
  attempt: ReviewedCurriculumAttempt,
  outcome: ProgressionOutcome,
  input: ProgressionInput,
) {
  const snapshot = input.snapshot;
  const units = outcome.criteria.filter(
    (criterion) => criterion.unitId !== undefined,
  );
  // Unit evidence must still correspond to a currently approved exact unit
  // lesson revision. Legacy whole-day evidence cannot satisfy unit criteria.
  if (units.length) {
    const criterion = units.find(
      (c) =>
        c.unitId === attempt.unitId &&
        c.unitRevision !== undefined &&
        c.unitRevision === attempt.unitRevision,
    );
    if (
      !criterion ||
      attempt.scores.length !== 1 ||
      attempt.scores[0]?.criterionId !== criterion.id ||
      !snapshot.eligibleActivities.some(
        (activity) =>
          activity.outcomeId === outcome.id &&
          activity.lessonRevision === attempt.lessonRevision &&
          activity.variantFingerprint === attempt.variantFingerprint &&
          activity.unitId === attempt.unitId &&
          activity.unitRevision === attempt.unitRevision &&
          activity.criterionIds.includes(criterion.id),
      )
    )
      return false;
  } else if (attempt.unitId || attempt.unitRevision) return false;
  return (
    attempt.ownerId === snapshot.ownerId &&
    attempt.curriculumId === snapshot.curriculumId &&
    attempt.outcomeId === outcome.id &&
    attempt.meaningRevision === outcome.meaningRevision &&
    attempt.rubricRevision === outcome.rubricRevision &&
    Date.parse(attempt.attemptedAt) <= Date.parse(input.now) &&
    new Set(attempt.scores.map((score) => score.criterionId)).size ===
      attempt.scores.length &&
    (attempt.curriculumRevision === snapshot.curriculumRevision ||
      input.acceptedCarry.some(
        (mapping) =>
          mapping.evidenceId === attempt.evidenceId &&
          mapping.fromRevision === attempt.curriculumRevision &&
          mapping.toRevision === snapshot.curriculumRevision &&
          mapping.outcomeId === outcome.id &&
          mapping.meaningRevision === outcome.meaningRevision &&
          mapping.rubricRevision === outcome.rubricRevision,
      ))
  );
}

function qualifyingLevel(
  attempt: ReviewedCurriculumAttempt,
  older: readonly ReviewedCurriculumAttempt[],
  criterionId: string,
  criterionMeaning: string,
): number | undefined {
  if (attempt.kind === "formative")
    return attempt.hintCount === 0 ? evidenceOrder.formative : undefined;
  // A new question ID, a copied answer or hints do not establish transfer.
  if (
    attempt.hintCount !== 0 ||
    attempt.taskNovelty !== "unseen" ||
    !attempt.materiallyDifferent ||
    older.some(
      (event) => event.variantFingerprint === attempt.variantFingerprint,
    ) ||
    !older.some(
      (event) =>
        event.outcomeId === attempt.outcomeId &&
        event.variantFingerprint !== attempt.variantFingerprint &&
        event.scores.some(
          (score) =>
            score.criterionId === criterionId &&
            score.meaningRevision === criterionMeaning,
        ),
    )
  )
    return undefined;
  if (attempt.kind === "delayed-recall") {
    const earlierPass = older.some(
      (event) =>
        event.outcomeId === attempt.outcomeId &&
        event.hintCount === 0 &&
        Date.parse(attempt.attemptedAt) - Date.parse(event.attemptedAt) >=
          sixDaysMs &&
        event.scores.some(
          (score) =>
            score.criterionId === criterionId &&
            score.meaningRevision === criterionMeaning &&
            score.result === "pass",
        ),
    );
    return earlierPass ? evidenceOrder["delayed-recall"] : undefined;
  }
  return evidenceOrder.transfer;
}

function evaluateOutcome(
  outcome: ProgressionOutcome,
  input: ProgressionInput,
  history: readonly ReviewedCurriculumAttempt[],
) {
  const attempts = history.filter((item) =>
    eligibleAttempt(item, outcome, input),
  );
  const resolved = outcome.criteria.map((criterion) => {
    const observations = attempts.flatMap((attempt) => {
      const score = attempt.scores.find(
        (value) =>
          value.criterionId === criterion.id &&
          value.meaningRevision === criterion.meaningRevision,
      );
      if (!score) return [];
      const old = attempts.filter(
        (value) =>
          value.ownerId === input.snapshot.ownerId &&
          value.curriculumId === input.snapshot.curriculumId &&
          Date.parse(value.attemptedAt) < Date.parse(attempt.attemptedAt),
      );
      return [
        {
          attempt,
          score,
          level: qualifyingLevel(
            attempt,
            old,
            criterion.id,
            criterion.meaningRevision,
          ),
        },
      ];
    });
    const last = observations.at(-1);
    if (!last) return { id: criterion.id, supported: false, observed: false };
    const lastContrary = observations.reduce(
      (index, entry, i) => (entry.score.result !== "pass" ? i : index),
      -1,
    );
    const qualifying = observations
      .slice(lastContrary + 1)
      .reverse()
      .find(
        (entry) =>
          entry.score.result === "pass" &&
          entry.level !== undefined &&
          entry.level >= evidenceOrder[criterion.requiredEvidence],
      );
    const supported = qualifying !== undefined;
    return {
      id: criterion.id,
      supported,
      observed: true,
      evidenceId: (qualifying ?? last).attempt.evidenceId,
    };
  });
  return {
    outcome,
    complete: resolved.every((criterion) => criterion.supported),
    observed: resolved.some((criterion) => criterion.observed),
    observedCriterionIds: resolved
      .filter((criterion) => criterion.observed)
      .map((criterion) => criterion.id),
    missing: resolved
      .filter((criterion) => !criterion.supported)
      .map((criterion) => criterion.id),
    evidenceIds: resolved.flatMap((criterion) =>
      criterion.evidenceId ? [criterion.evidenceId] : [],
    ),
  };
}

function eligibleActivity(
  snapshot: ProgressionInput["snapshot"],
  outcomeId: string,
  missingCriteria: readonly string[],
  history: readonly ReviewedCurriculumAttempt[],
  freshPractice: boolean,
): EligibleCurriculumActivity | undefined {
  const seen = new Set(history.map((entry) => entry.variantFingerprint));
  return snapshot.eligibleActivities
    .filter(
      (item) =>
        item.outcomeId === outcomeId &&
        item.minutes <= snapshot.remainingMinutes &&
        missingCriteria.some((criterionId) =>
          item.criterionIds.includes(criterionId),
        ) &&
        (!freshPractice ||
          ((item.kind === "practice" || item.kind === "review") &&
            !seen.has(item.variantFingerprint))),
    )
    .sort(
      (a, b) =>
        b.criterionIds.filter((id) => missingCriteria.includes(id)).length -
          a.criterionIds.filter((id) => missingCriteria.includes(id)).length ||
        a.minutes - b.minutes ||
        a.id.localeCompare(b.id),
    )[0];
}

/** Pure policy over a currently authorized snapshot and committed reviewed evidence. */
export function recommendCurriculumProgression(
  raw: ProgressionInput,
): ProgressionDecision {
  const input = ProgressionInput.parse(raw);
  if (!validGraph(input))
    throw new Error("Invalid curriculum progression graph");
  const snapshot = input.snapshot;
  const history = input.attempts
    .filter(
      (attempt) =>
        attempt.ownerId === snapshot.ownerId &&
        attempt.curriculumId === snapshot.curriculumId &&
        Date.parse(attempt.attemptedAt) <= Date.parse(input.now),
    )
    .sort(
      (a, b) =>
        Date.parse(a.attemptedAt) - Date.parse(b.attemptedAt) ||
        a.evidenceId.localeCompare(b.evidenceId),
    );
  if (
    new Set(history.map((attempt) => attempt.evidenceId)).size !==
    history.length
  )
    throw new Error("Duplicate curriculum progression evidence");
  const results = snapshot.outcomes.map((outcome) =>
    evaluateOutcome(outcome, input, history),
  );
  const byId = new Map(results.map((item) => [item.outcome.id, item]));
  const evidenceIds = sorted(
    history
      .filter((attempt) => {
        const outcome = byId.get(attempt.outcomeId)?.outcome;
        return (
          outcome !== undefined && eligibleAttempt(attempt, outcome, input)
        );
      })
      .map((attempt) => attempt.evidenceId),
  );
  const rubricRevisions = sorted(
    snapshot.outcomes.map((outcome) => outcome.rubricRevision),
  );
  const base = {
    ownerId: snapshot.ownerId,
    curriculumId: snapshot.curriculumId,
    curriculumRevision: snapshot.curriculumRevision,
    policyVersion: progressionVersion,
    ...(snapshot.currentOutcomeId
      ? { currentOutcomeId: snapshot.currentOutcomeId }
      : {}),
    ...(snapshot.currentLessonRevision
      ? { currentLessonRevision: snapshot.currentLessonRevision }
      : {}),
    selectionVersion: snapshot.selectionVersion,
    inputEvidenceIds: sorted(history.map((entry) => entry.evidenceId)),
    ...(snapshot.outcomes.some((outcome) =>
      outcome.criteria.some((criterion) => criterion.unitId !== undefined),
    )
      ? {
          unitProgress: results.flatMap((result) =>
            result.outcome.criteria.flatMap((criterion) =>
              criterion.unitId
                ? [
                    {
                      dayOutcomeId: result.outcome.id,
                      unitId: criterion.unitId,
                      ...(criterion.unitRevision
                        ? { unitRevision: criterion.unitRevision }
                        : {}),
                      criterionId: criterion.id,
                      status: result.missing.includes(criterion.id)
                        ? result.observedCriterionIds.includes(criterion.id)
                          ? ("unresolved" as const)
                          : ("not-reviewed" as const)
                        : ("reviewed-satisfied" as const),
                    },
                  ]
                : [],
            ),
          ),
        }
      : {}),
    evidenceIds,
    rubricRevisions,
    // Include context and consumed evidence, but not wall clock, raw answers or keys.
    decisionId: key("curriculum-progress", [
      progressionVersion,
      {
        ...snapshot,
        eligibleActivities: [...snapshot.eligibleActivities].sort((a, b) =>
          a.id.localeCompare(b.id),
        ),
      },
      history.map((attempt) => attempt.evidenceId),
      results.map((result) => [result.outcome.id, result.missing]),
    ]),
    createdAt: input.now,
  };
  const ready = (outcome: ProgressionOutcome) =>
    outcome.prerequisites.every((id) => byId.get(id)?.complete === true);
  const current = snapshot.currentOutcomeId
    ? byId.get(snapshot.currentOutcomeId)
    : undefined;
  const first = results.find((item) => !item.complete);
  if (!first)
    return ProgressionDecision.parse({
      ...base,
      route: "complete",
      reason:
        "All currently expanded study outcomes meet the scoped reviewed completion rule; future milestones and shared mastery remain separate.",
    });
  const target = current && !current.complete ? current : first;
  const unready = (item: typeof target): typeof target | undefined => {
    for (const id of item.outcome.prerequisites) {
      const prior = byId.get(id);
      if (!prior || prior.complete) continue;
      return unready(prior) ?? prior;
    }
    return undefined;
  };
  const bridge = unready(target);
  const chosen =
    bridge ??
    (ready(target.outcome)
      ? target
      : (results.find((item) => !item.complete && ready(item.outcome)) ??
        target));
  const unitScoped = chosen.outcome.criteria.some(
    (criterion) => criterion.unitId !== undefined,
  );
  const missingCriteria = unitScoped
    ? chosen.missing.slice(0, 1)
    : chosen.missing;
  const fresh = unitScoped
    ? missingCriteria.some((id) => chosen.observedCriterionIds.includes(id))
    : chosen.observed;
  const activity = eligibleActivity(
    unitScoped
      ? {
          ...snapshot,
          eligibleActivities: snapshot.eligibleActivities.filter(
            (activity) =>
              activity.outcomeId !== chosen.outcome.id ||
              (activity.prerequisiteCriterionIds ?? []).every(
                (id) => !chosen.missing.includes(id),
              ),
          ),
        }
      : snapshot,
    chosen.outcome.id,
    missingCriteria,
    history,
    fresh,
  );
  const route = bridge ? "bridge" : fresh ? "practice" : "advance";
  const reason = bridge
    ? "A required prerequisite has no qualifying current evidence; return to that prerequisite before advancing."
    : fresh
      ? "A criterion remains unresolved after a reviewed attempt; offer a fresh application or review, not the answered item."
      : current?.complete
        ? "The current outcome meets its reviewed criteria; the next dependency-ready outcome is eligible."
        : "This dependency-ready outcome is the next planned study objective.";
  if (activity)
    return ProgressionDecision.parse({
      ...base,
      route,
      reason,
      targetOutcomeId: chosen.outcome.id,
      activityId: activity.id,
      criterionIds: chosen.missing,
    });
  const alternate = (unitScoped ? [] : results)
    .filter(
      (item) =>
        item.outcome.id !== chosen.outcome.id &&
        !item.complete &&
        ready(item.outcome),
    )
    .map((item) => ({
      item,
      activity: eligibleActivity(
        snapshot,
        item.outcome.id,
        item.missing,
        history,
        item.observed,
      ),
    }))
    .find((value) => value.activity !== undefined);
  if (alternate?.activity)
    return ProgressionDecision.parse({
      ...base,
      route: alternate.item.observed ? "practice" : "advance",
      targetOutcomeId: alternate.item.outcome.id,
      activityId: alternate.activity.id,
      criterionIds: alternate.item.missing,
      reason:
        "The preferred route has no fresh reviewed activity fitting the budget; an independent eligible alternative remains available.",
    });
  return ProgressionDecision.parse({
    ...base,
    route: "pending",
    targetOutcomeId: chosen.outcome.id,
    criterionIds: chosen.missing,
    reason:
      snapshot.remainingMinutes === 0
        ? "No study time remains; keep completed and in-progress sessions unchanged."
        : fresh
          ? "A fresh, reviewed scenario is required before another attempt; the unresolved outcome remains visible."
          : reason + " Prepare current reviewed material for this outcome.",
    pendingReason:
      snapshot.remainingMinutes === 0
        ? "no-time"
        : fresh
          ? "review-required"
          : "no-reviewed-activity",
  });
}
