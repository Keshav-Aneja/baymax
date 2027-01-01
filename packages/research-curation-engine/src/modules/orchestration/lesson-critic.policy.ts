import type {
  KnowledgePackage,
  RunDecision,
} from "@baymax/contracts/research-curation";
import type { ResearchInput } from "../ranking/ranking.policy.ts";
import {
  decisionForRun,
  orderReviewedUnits,
  prepareLesson,
  validSelection,
  type LessonRunInput,
} from "../curation/lesson-selection.policy.ts";
import {
  allocateUnitMinutes,
  type ReviewedUnit,
} from "../curation/reviewed-unit.policy.ts";
import { relevanceTarget } from "../../shared/relevance.policy.ts";
import { critiquePackage } from "./critic.policy.ts";

/** Recompute membership, scope, support, preparation, check revision and the
 * exact whole-unit minutes from authoritative read data. Do not re-run the
 * greedy chooser or trust a cached ready decision. */
export function critiqueLesson(
  value: KnowledgePackage,
  saved: readonly RunDecision[],
  runs: LessonRunInput[],
  input: ResearchInput,
  at: string,
) {
  if (
    value.userId !== input.context.profile.userId ||
    value.profileVersion !== input.context.profile.version ||
    saved.length !== value.researchRunIds.length ||
    runs.length !== value.researchRunIds.length ||
    value.researchRunIds.some(
      (id) =>
        !runs.some((r) => r.run.id === id) ||
        !saved.some((d) => d.runId === id),
    )
  )
    return { valid: false as const, reason: "unassessed" as const };
  const prepared = prepareLesson(
    runs,
    input,
    {
      runIds: value.researchRunIds,
      maxMinutes: value.maxMinutes,
      mode: value.mode,
    },
    at,
  );
  const selected: ReviewedUnit[] = [];
  for (const decision of saved) {
    const run = prepared.runs.find((r) => r.input.run.id === decision.runId);
    if (!run) return { valid: false as const, reason: "unassessed" as const };
    for (const unit of decision.units) {
      const found = run.candidates.find(
        (c) =>
          c.unit.id === unit.id &&
          JSON.stringify(c.unit) === JSON.stringify(unit),
      );
      if (!found) return { valid: false as const, reason: "no-check" as const };
      if (run.input.run.status !== "completed")
        return { valid: false as const, reason: "no-run" as const };
      selected.push(found);
    }
  }
  const budget = Math.min(
    value.maxMinutes,
    input.context.effective.learningBudgetMinutes ?? value.maxMinutes,
  );
  if (!validSelection(selected, prepared.runs, budget))
    return { valid: false as const, reason: "time" as const };
  const ordered = orderReviewedUnits(selected, prepared.runs);
  const expected = ordered.flatMap(allocateUnitMinutes);
  if (
    JSON.stringify(expected) !== JSON.stringify(value.sequence) ||
    value.estimatedMinutes !==
      expected.reduce((s, i) => s + i.estimatedMinutes, 0)
  )
    return { valid: false as const, reason: "inadequate-support" as const };
  const decisions = prepared.runs.map((r) => decisionForRun(r, ordered));
  if (JSON.stringify(decisions) !== JSON.stringify(saved))
    return { valid: false as const, reason: "inadequate-support" as const };
  if (value.sequence.length) {
    const targets = new Map(
      runs.map((r) => [
        r.run.id,
        relevanceTarget(r.run, r.brief, input.context.topics),
      ]),
    );
    const reasons = critiquePackage(
      value,
      runs.flatMap((r) => r.bundles),
      at,
      targets,
    );
    if (reasons.length)
      return { valid: false as const, reason: "conflict" as const };
  }
  return { valid: true as const, decisions };
}
