import {
  AdvisorInput,
  AdvisorOutput,
  type AdvisorOutcome,
} from "@baymax/contracts/research-curation";
import type {
  ObjectivePlan,
  SearchGroup,
} from "@baymax/contracts/knowledge-opportunities";
const exactIds = (expected: readonly string[], actual: readonly string[]) =>
  expected.length === actual.length &&
  new Set(expected).size === expected.length &&
  new Set(actual).size === actual.length &&
  expected.every((id) => actual.includes(id));
export function validateAdvice(
  input: AdvisorInput,
  raw: unknown,
): AdvisorOutcome {
  const parsed = AdvisorOutput.safeParse(raw);
  if (!parsed.success) return { kind: "fallback", reason: "invalid" };
  const advice = parsed.data;
  if (input.kind === "group" && advice.kind === "group") {
    if (
      advice.groups.length > input.maxGroups ||
      !exactIds(
        input.criteria.map((c) => c.id),
        advice.groups.flatMap((g) => g.criterionIds),
      )
    )
      return { kind: "fallback", reason: "invalid" };
  } else if (input.kind === "rank" && advice.kind === "rank") {
    if (
      !exactIds(
        input.candidates.map((c) => c.id),
        advice.items.map((i) => i.id),
      )
    )
      return { kind: "fallback", reason: "invalid" };
  } else return { kind: "fallback", reason: "invalid" };
  return { kind: "accepted", advice };
}
export const advisorFit = {
  direct: 1,
  partial: 0.6,
  mention: 0.15,
  unrelated: 0,
} as const;
export function blendPotential(
  deterministic: number,
  fit: keyof typeof advisorFit,
) {
  return 0.8 * deterministic + 0.2 * advisorFit[fit];
}
export function coherentGrouping(
  plan: ObjectivePlan,
  groups: readonly SearchGroup[],
  proposed: readonly string[][],
) {
  const criteria = groups.flatMap((g) => g.criterionIds);
  if (
    !exactIds([...new Set(criteria)], proposed.flat()) ||
    proposed.length > groups.length
  )
    return false;
  for (const g of proposed) {
    const members = plan.facets.flatMap((f) =>
      f.criteria.filter((c) => g.includes(c.id)).map((c) => ({ f, c })),
    );
    const first = members[0];
    if (!first || members.length !== g.length) return false;
    if (
      members.some(
        ({ f, c }) =>
          f.role !== first.f.role ||
          c.relation !== first.c.relation ||
          c.subject !== first.c.subject ||
          JSON.stringify(c.conditions) !== JSON.stringify(first.c.conditions) ||
          f.afterFacetIds.some((id) => members.some((m) => m.f.id === id)) ||
          JSON.stringify(f.confirmedPrerequisiteConceptIds) !==
            JSON.stringify(first.f.confirmedPrerequisiteConceptIds),
      )
    )
      return false;
    if (
      first.f.role === "comparison" &&
      members.some(({ c }) => c.object !== first.c.object)
    )
      return false;
  }
  return true;
}
export type VectorRank = {
  key: string;
  model: string;
  dimensions: number;
  version: number;
  rank: number;
};
export function reciprocalRankFusion(
  lexical: readonly { key: string; version: number }[],
  vectors: readonly VectorRank[],
  model: string,
  dimensions: number,
) {
  if (
    !vectors.length ||
    !model ||
    !Number.isInteger(dimensions) ||
    dimensions <= 0
  )
    return lexical.map((x) => x.key);
  const eligible = new Map(lexical.map((x) => [x.key, x.version]));
  const matching = vectors.filter(
    (v) =>
      eligible.get(v.key) === v.version &&
      v.model === model &&
      v.dimensions === dimensions &&
      Number.isInteger(v.rank) &&
      v.rank > 0,
  );
  if (
    !matching.length ||
    new Set(matching.map((v) => v.key)).size !== matching.length ||
    new Set(matching.map((v) => v.rank)).size !== matching.length
  )
    return lexical.map((x) => x.key);
  const ranks = new Map(matching.map((v) => [v.key, v.rank]));
  const score = (x: { key: string; version: number }, i: number) =>
    1 / (60 + i + 1) +
    (ranks.has(x.key) ? 1 / (60 + (ranks.get(x.key) ?? 0)) : 0);
  return lexical
    .map((x, i) => ({ key: x.key, score: score(x, i), i }))
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .map((x) => x.key);
}
