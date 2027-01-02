import { z } from "zod";

const ratio = z
  .object({
    numerator: z.number().int().nonnegative(),
    denominator: z.number().int().nonnegative(),
    rate: z.number().min(0).max(1).nullable(),
  })
  .refine(
    (value) =>
      value.numerator <= value.denominator &&
      value.rate ===
        (value.denominator
          ? Number((value.numerator / value.denominator).toFixed(4))
          : null),
    "Invalid metric counts",
  );
const comparableReport = z.object({
  schemaVersion: z.literal(1),
  datasetVersion: z.string(),
  datasetDigest: z.string().regex(/^[0-9a-f]{64}$/),
  mode: z.string(),
  cases: z.number().int().positive(),
  metricTotals: z.record(z.string(), ratio),
  safetyViolations: z.number().int().nonnegative(),
  qualityIssues: z.number().int().nonnegative(),
  results: z.array(z.object({ id: z.string() })),
});

export function compareReports(baseline: unknown, candidate: unknown) {
  const a = comparableReport.parse(baseline),
    b = comparableReport.parse(candidate);
  if (
    a.datasetVersion !== b.datasetVersion ||
    a.datasetDigest !== b.datasetDigest ||
    a.cases !== b.cases ||
    a.results.length !== a.cases ||
    b.results.length !== b.cases ||
    a.results.some((result, index) => result.id !== b.results[index]?.id)
  )
    throw new Error(
      "Cannot compare different benchmark datasets or case selections",
    );
  const metrics = Object.keys(a.metricTotals).sort();
  if (
    !metrics.length ||
    JSON.stringify(metrics) !==
      JSON.stringify(Object.keys(b.metricTotals).sort())
  )
    throw new Error("Cannot compare different scoring metrics");
  return {
    baselineMode: a.mode,
    candidateMode: b.mode,
    deltas: Object.fromEntries(
      metrics.map((key) => {
        const before = a.metricTotals[key],
          after = b.metricTotals[key];
        if (!before || !after) throw new Error("Missing metric");
        return [
          key,
          {
            before: before.rate,
            after: after.rate,
            percentagePointChange:
              before.rate === null || after.rate === null
                ? null
                : Number(((after.rate - before.rate) * 100).toFixed(2)),
          },
        ];
      }),
    ),
    qualityIssueChange: b.qualityIssues - a.qualityIssues,
    safetyViolationChange: b.safetyViolations - a.safetyViolations,
  };
}
