import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import {
  CurriculumOutline,
  curriculumUnitPlanIssues,
  LearningEnvironmentBinding,
  type LearningEnvironmentSelection,
  type CurriculumRequest,
  SubjectExpertSuggestion,
} from "@baymax/contracts/knowledge-opportunities/curriculum";
import { blockedTopic } from "../learning-planner/learning-graph.policy.ts";
import {
  normalizeObjective,
  objectiveKey,
} from "../learning-planner/objective-identity.policy.ts";
import { includesPhrase } from "../../shared/eligibility.policy.ts";

export class CurriculumValidationError extends Error {}

function requireCondition(condition: boolean, reason: string) {
  if (!condition) throw new CurriculumValidationError(reason);
}

/** Bind exact owner-reported selection to an immutable, owner-scoped version. */
export function bindLearningEnvironment(
  userId: string,
  selection: LearningEnvironmentSelection,
  at: string,
  previous?: LearningEnvironmentBinding,
): LearningEnvironmentBinding {
  if (
    selection.setup.status !== "planned" &&
    Date.parse(selection.setup.observedAt) > Date.parse(at)
  )
    throw new CurriculumValidationError(
      "Reported setup observation must not be in the future",
    );
  const id = objectiveKey("learning-environment", [
    userId,
    selection.tool,
    selection.runtime,
    selection.artifactId,
    selection.artifactVersion ?? "",
  ]);
  const revisionId = objectiveKey("environment-revision", [
    id,
    JSON.stringify(selection),
  ]);
  if (previous?.id === id && previous.revisionId === revisionId)
    return previous;
  return LearningEnvironmentBinding.parse({
    id,
    revisionId,
    policyVersion: "learning-environment-v1",
    authority: "owner-reported",
    selection,
    selectedAt: at,
  });
}

export function environmentWithinScope(
  context: LearnerContext,
  selection: LearningEnvironmentSelection,
) {
  return respectsExclusions(
    context,
    [
      selection.tool,
      selection.runtime,
      selection.artifactId,
      selection.artifactVersion ?? "",
      ...selection.constraints,
      selection.setup.status === "planned" ? "" : selection.setup.observation,
    ].join(" "),
  );
}

export function relevantPreparation(
  context: LearnerContext,
  input: CurriculumRequest,
) {
  const scope = input.goal + " " + (input.projectPreference ?? "");
  return context.effective.knowledge
    .filter(
      (state) =>
        state.level === "mastered" &&
        state.confidence >= 0.8 &&
        state.distinctQuestions >= 2 &&
        state.evidenceIds.length > 0,
    )
    .flatMap((state) => {
      const topic = context.topics.find((item) => item.id === state.conceptId);
      if (!topic || blockedTopic(context, topic.id)) return [];
      if (
        ![topic.label, ...topic.aliases].some((label) =>
          includesPhrase(scope, label),
        )
      )
        return [];
      return [topic.label];
    })
    .slice(0, 12);
}

export function respectsExclusions(context: LearnerContext, text: string) {
  return !context.topics
    .filter((topic) => blockedTopic(context, topic.id))
    .some((topic) =>
      [topic.label, ...topic.aliases].some((label) =>
        includesPhrase(text, label),
      ),
    );
}

/** Keep advisory concepts inside the owner's permitted scope. If an excluded
 * concept is removed, its dependent suggestions are removed too rather than
 * pretending their prerequisites are satisfied. */
export function scopeExpertSuggestion(
  raw: SubjectExpertSuggestion,
  context: LearnerContext,
): SubjectExpertSuggestion {
  const allowedText = (...parts: string[]) =>
    respectsExclusions(context, parts.join(" "));
  const retained = new Set<string>();
  const concepts = raw.concepts.filter((concept) => {
    if (
      !allowedText(
        concept.title,
        concept.rationale,
        concept.observableCapability,
      ) ||
      !concept.prerequisiteIds.every((id) => retained.has(id))
    )
      return false;
    retained.add(concept.id);
    return true;
  });
  return SubjectExpertSuggestion.parse({
    ...raw,
    recommendedFocus: allowedText(raw.recommendedFocus)
      ? raw.recommendedFocus
      : "Focus on the permitted current-window concept suggestions listed here.",
    concepts,
    misconceptions: raw.misconceptions.filter(
      (item) =>
        retained.has(item.conceptId) &&
        allowedText(item.misconception, item.teachingCheck),
    ),
    experiments: raw.experiments.filter(
      (item) =>
        item.conceptIds.every((id) => retained.has(id)) &&
        allowedText(item.title, item.task, item.expectedObservation),
    ),
    researchLeads: raw.researchLeads.filter((item) =>
      allowedText(item.query, item.rationale),
    ),
  });
}

export function validateOutline(
  raw: CurriculumOutline,
  request: CurriculumRequest,
  context: LearnerContext,
  requireLearningUnits = false,
): CurriculumOutline {
  const outline = CurriculumOutline.parse(raw);
  const weeklyBudget = request.studyDays * request.minutesPerDay;
  requireCondition(
    outline.milestones.length === request.weeks,
    "Provide exactly one milestone per requested week, or explicitly offer a capacity conflict",
  );
  const outcomes = new Map<
    string,
    { week: number; stableId: string; dependencies: string[] }
  >();
  const stableIds = new Set<string>();
  for (const [index, milestone] of outline.milestones.entries()) {
    requireCondition(
      milestone.week === index + 1,
      "Milestones must be chronological consecutive weeks",
    );
    requireCondition(
      milestone.outcomes.reduce(
        (sum, outcome) => sum + outcome.estimatedMinutes,
        0,
      ) <= weeklyBudget,
      "Milestone week " +
        milestone.week +
        " estimates total " +
        milestone.outcomes.reduce(
          (sum, outcome) => sum + outcome.estimatedMinutes,
          0,
        ) +
        " minutes, beyond the " +
        weeklyBudget +
        "-minute budget; defer or narrow scope.",
    );
    for (const outcome of milestone.outcomes) {
      requireCondition(!outcomes.has(outcome.id), "Duplicate outcome ID");
      requireCondition(
        new Set(outcome.prerequisiteIds).size ===
          outcome.prerequisiteIds.length,
        "Duplicate prerequisite ID",
      );
      requireCondition(
        outcome.prerequisiteIds.every((id) => outcomes.has(id)),
        "Prerequisite is missing, cyclic, or scheduled after dependent outcome",
      );
      const stableId = objectiveKey("outcome", [
        normalizeObjective(outcome.title),
        normalizeObjective(outcome.completionCriterion),
      ]);
      requireCondition(!stableIds.has(stableId), "Duplicate outcome meaning");
      stableIds.add(stableId);
      outcomes.set(outcome.id, {
        week: milestone.week,
        stableId,
        dependencies: outcome.prerequisiteIds,
      });
    }
  }
  requireCondition(
    outline.studyDays.length === request.studyDays,
    "First week must account for each requested study day",
  );
  const unitIssues = curriculumUnitPlanIssues(
    outline.studyDays,
    request.minutesPerDay,
    requireLearningUnits,
  );
  requireCondition(unitIssues.length === 0, unitIssues.join("; "));
  const firstUses = new Map<string, number>();
  for (const [index, day] of outline.studyDays.entries()) {
    requireCondition(
      day.day === index + 1 && day.ordinal === day.day,
      "First week study-day numbering must be consecutive",
    );
    requireCondition(
      new Set(day.outcomeIds).size === day.outcomeIds.length,
      "Duplicate daily outcome reference",
    );
    requireCondition(
      day.outcomeIds.every((id) => outcomes.get(id)?.week === 1),
      "First week refers to a missing or future outcome",
    );
    requireCondition(
      day.activities.reduce((total, activity) => total + activity.minutes, 0) <=
        request.minutesPerDay,
      "Study day exceeds available minutes",
    );
    requireCondition(
      day.activities.some((a) => a.kind === "practice") &&
        day.activities.some((a) => a.kind === "check") &&
        day.activities.some((a) => a.kind === "concept" || a.kind === "review"),
      "Every study day requires a concept or review activity, practice, and a check",
    );
    for (const id of day.outcomeIds) {
      if (!firstUses.has(id)) firstUses.set(id, day.day);
    }
  }
  for (const [id, value] of outcomes.entries()) {
    if (value.week !== 1) continue;
    const firstUse = firstUses.get(id);
    requireCondition(
      firstUse !== undefined,
      "First-week milestone is not represented in daily activities",
    );
    if (firstUse === undefined) continue;
    requireCondition(
      value.dependencies.every(
        (dep) => (firstUses.get(dep) ?? Number.POSITIVE_INFINITY) <= firstUse,
      ),
      "Study day introduces a dependent outcome before its prerequisite",
    );
  }
  const permitted = [
    outline.finishLine,
    ...outline.milestones.flatMap((m) => [
      m.title,
      m.artifact,
      ...m.outcomes.flatMap((o) => [o.title, o.completionCriterion]),
    ]),
    ...outline.studyDays.flatMap((d) => [
      ...d.concepts,
      d.promise,
      d.completionCriterion,
      ...d.activities.map((a) => a.title),
      ...(d.learningUnits ?? []).flatMap((u) => [
        u.title,
        u.purpose,
        u.criterion.description,
        u.successCondition,
      ]),
    ]),
  ];
  requireCondition(
    permitted.every((text) => respectsExclusions(context, text)),
    "The plan conflicts with an excluded learner topic",
  );
  const stable = (id: string) => {
    const result = outcomes.get(id);
    if (!result)
      throw new CurriculumValidationError("Unresolved outcome reference");
    return result.stableId;
  };
  // Normalize model-chosen keys to durable semantic IDs; all references are
  // resolved before publication. Immutable draft identity supplies revision scope.
  const unitIds = new Map<string, string>();
  const canonicalIds = new Set<string>();
  for (const day of outline.studyDays)
    for (const unit of day.learningUnits ?? []) {
      const id = objectiveKey("unit", [
        day.ordinal,
        normalizeObjective(unit.title),
        normalizeObjective(unit.criterion.description),
        normalizeObjective(unit.successCondition),
        unit.kind,
      ]);
      requireCondition(
        !canonicalIds.has(id),
        "Duplicate semantic learning unit",
      );
      unitIds.set(unit.id, id);
      canonicalIds.add(id);
    }
  const stableUnit = (id: string) => {
    const result = unitIds.get(id);
    if (!result)
      throw new CurriculumValidationError("Unresolved learning unit reference");
    return result;
  };
  return CurriculumOutline.parse({
    ...outline,
    milestones: outline.milestones.map((milestone) => ({
      ...milestone,
      outcomes: milestone.outcomes.map((outcome) => ({
        ...outcome,
        id: stable(outcome.id),
        prerequisiteIds: outcome.prerequisiteIds.map(stable),
      })),
    })),
    studyDays: outline.studyDays.map((day) => ({
      ...day,
      outcomeIds: day.outcomeIds.map(stable),
      ...(day.learningUnits
        ? {
            learningUnits: day.learningUnits.map((unit) => {
              const id = stableUnit(unit.id);
              return {
                ...unit,
                id,
                criterion: {
                  ...unit.criterion,
                  id: objectiveKey("unit-criterion", [
                    id,
                    normalizeObjective(unit.criterion.description),
                  ]),
                },
                outcomeIds: unit.outcomeIds.map(stable),
                prerequisiteUnitIds: unit.prerequisiteUnitIds.map(stableUnit),
              };
            }),
          }
        : {}),
    })),
  });
}
