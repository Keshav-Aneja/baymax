import { createHash } from "node:crypto";
import { z } from "zod";
import { learningCases } from "./learning-cases.ts";
import { learningBudget } from "./learning.runner.ts";
import { Arm } from "./learning.validators.ts";
import type { LearningScore } from "./learning.scoring.ts";

export const dataset = "learning-synthetic-v1";
export const metrics = "learning-loss-v1";
export const digest = createHash("sha256")
  .update(
    JSON.stringify({ learningCases, learningBudget, queries: 10, limit: 10 }),
  )
  .digest("hex");
const round = (x: number) => Number(x.toFixed(4));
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
  caseId: z.string(),
  arm: Arm,
  minutes: z.number(),
  intentOnly: z.boolean(),
  reverse: z.boolean(),
  requestKey: z.string(),
  outcomes: z.array(z.object({ id: z.string(), stage: z.string() })),
});
type ComparisonRow = z.infer<typeof comparisonRow>;
function key(row: ComparisonRow) {
  return [
    row.caseId,
    row.arm,
    row.minutes,
    row.intentOnly,
    row.reverse,
    row.requestKey,
  ].join("/");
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
  };
}
export function compareLearning(raw: unknown, rows: LearningScore[]) {
  const saved = z
    .object({
      dataset: z.literal(dataset),
      metrics: z.literal(metrics),
      digest: z.literal(digest),
      rows: comparisonRow.array(),
    })
    .parse(raw);
  const index = new Map(saved.rows.map((row) => [key(row), row]));
  if (index.size !== saved.rows.length || index.size !== rows.length)
    throw Error("Unpaired baseline");
  return rows.map((row) => {
    const control = index.get(key(row));
    if (
      !control ||
      control.outcomes.map((o) => o.id).join("/") !==
        row.outcomes.map((o) => o.id).join("/")
    )
      throw Error("Missing matched control");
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
