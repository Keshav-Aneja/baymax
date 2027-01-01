import { createHash } from "node:crypto";
import { z } from "zod";
import { learningCases } from "./learning-cases.ts";
import { learningBudget } from "./learning.runner.ts";
import { Arm, Disposition } from "./learning.validators.ts";
import { stages, type LearningScore } from "./learning.scoring.ts";

export const dataset = "learning-synthetic-v1";
export const metrics = "learning-loss-v1";
export const digest = createHash("sha256")
  .update(
    JSON.stringify({ learningCases, learningBudget, queries: 10, limit: 10 }),
  )
  .digest("hex");
const round = (x: number) => Number(x.toFixed(4));
function macro(values: (number | null)[]) {
  const defined = values.filter((value): value is number => value !== null);
  return defined.length
    ? round(defined.reduce((n, value) => n + value, 0) / defined.length)
    : null;
}
function timing(values: number[]) {
  const ordered = values.slice().sort((a, b) => a - b);
  return {
    p50: ordered[Math.ceil(ordered.length / 2) - 1],
    p95: ordered[Math.ceil(ordered.length * 0.95) - 1],
  };
}
export function summarize(rows: LearningScore[]) {
  const groups = new Map<string, LearningScore[]>();
  for (const row of rows) {
    const id = [
      row.arm,
      row.minutes,
      row.intentOnly,
      row.reverse,
      row.requestKey,
    ].join("/");
    const group = groups.get(id) ?? [];
    group.push(row);
    groups.set(id, group);
  }
  return Array.from(groups, ([group, results]) => ({
    group,
    n: results.length,
    ready: results.filter((r) => r.disposition === "ready").length,
    incompleteReady: results.filter((r) => r.incompleteReady).length,
    dispositions: Object.fromEntries(
      Disposition.options.map((status) => [
        status,
        results.filter((r) => r.disposition === status).length,
      ]),
    ),
    // Undefined answerable denominators are not credited as success or treated as zero.
    answerableCoverage: macro(results.map((r) => r.answerableCoverage.rate)),
    precisionAt5: macro(results.map((r) => r.precisionAt5.rate)),
    citationCounts: {
      valid: results.reduce((n, r) => n + r.citations.numerator, 0),
      total: results.reduce((n, r) => n + r.citations.denominator, 0),
    },
    coverage: round(
      results.reduce((n, r) => n + (r.coverage.rate ?? 0), 0) / results.length,
    ),
    initialSlots: results.reduce((n, r) => n + r.initialSlots, 0),
    leadSlots: results.reduce((n, r) => n + r.initialLeadSlots, 0),
    repeatSlots: results.reduce((n, r) => n + r.initialRepeatSlots, 0),
    milliseconds: Object.fromEntries(
      (["acquisition", "discovery", "research", "handoff"] as const).map(
        (k) => [k, timing(results.map((r) => r.durations[k]))],
      ),
    ),
  }));
}
const comparisonRow = z.object({
  caseId: z.string().min(1),
  arm: Arm,
  minutes: z.number().int().positive(),
  intentOnly: z.boolean(),
  reverse: z.boolean(),
  requestKey: z.string().min(1),
  disposition: Disposition,
  outcomes: z
    .array(z.object({ id: z.string().min(1), stage: z.enum(stages) }))
    .min(1)
    .refine(
      (items) => new Set(items.map((item) => item.id)).size === items.length,
      "Duplicate outcome",
    ),
});
type ComparisonRow = z.infer<typeof comparisonRow>;
type TrialIdentity = Pick<
  ComparisonRow,
  "caseId" | "arm" | "minutes" | "intentOnly" | "reverse" | "requestKey"
> & {
  outcomes: readonly { id: string }[];
};
function key(row: TrialIdentity) {
  return JSON.stringify([
    row.caseId,
    row.arm,
    row.minutes,
    row.intentOnly,
    row.reverse,
    row.requestKey,
  ]);
}
function delta(before: ComparisonRow, after: ComparisonRow) {
  const covered = (r: ComparisonRow) =>
    r.outcomes.filter((o) => o.stage === "delivered").map((o) => o.id);
  const a = covered(before),
    b = covered(after);
  return {
    key: key(after),
    lost: a.filter((id) => !b.includes(id)),
    gained: b.filter((id) => !a.includes(id)),
    beforeDisposition: before.disposition,
    afterDisposition: after.disposition,
    stageChanges: before.outcomes.flatMap((old) => {
      const next = after.outcomes.find((o) => o.id === old.id);
      return next && next.stage !== old.stage
        ? [{ id: old.id, before: old.stage, after: next.stage }]
        : [];
    }),
  };
}
/** Validate historical control and the full selection before running any trial. */
export function matchLearningBaseline(
  raw: unknown,
  rows: readonly TrialIdentity[],
) {
  const saved = z
    .object({
      dataset: z.literal(dataset),
      metrics: z.literal(metrics),
      digest: z.literal(digest),
      rows: comparisonRow.array().min(1),
    })
    .parse(raw);
  const index = new Map(saved.rows.map((row) => [key(row), row]));
  if (
    index.size !== saved.rows.length ||
    index.size !== rows.length ||
    new Set(rows.map(key)).size !== rows.length
  )
    throw Error("Unpaired baseline");
  return rows.map((row) => {
    const control = index.get(key(row));
    if (
      !control ||
      JSON.stringify(control.outcomes.map((o) => o.id)) !==
        JSON.stringify(row.outcomes.map((o) => o.id))
    )
      throw Error("Missing matched control");
    return control;
  });
}
export function compareLearning(raw: unknown, rows: LearningScore[]) {
  const controls = matchLearningBaseline(raw, rows);
  return rows.map((row, index) => {
    const control = controls[index];
    if (!control) throw Error("Missing matched control");
    return delta(control, row);
  });
}
export function pairedLosses(rows: LearningScore[]) {
  return rows.flatMap((row) => {
    const control = rows.find(
      (r) =>
        r.arm === "seed" &&
        r.caseId === row.caseId &&
        r.intentOnly === row.intentOnly &&
        r.reverse === row.reverse &&
        r.minutes === row.minutes &&
        r.requestKey === row.requestKey,
    );
    return control && row.arm.startsWith("seed-plus-")
      ? [delta(control, row)]
      : [];
  });
}
