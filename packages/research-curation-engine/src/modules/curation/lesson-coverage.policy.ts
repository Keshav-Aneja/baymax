import type { ObjectivePlan } from "@baymax/contracts/knowledge-opportunities";
import {
  Coverage,
  type CriterionLink,
  type CriterionResult,
  type CuratedAtom,
  type EvidenceBundle,
} from "@baymax/contracts/research-curation";
import { gradeCoverage } from "./coverage.policy.ts";

/** Only reviewed links already verified against authoritative approved material
 * and exact selected claims/references may supplement the deterministic rule.
 * Opposing claims take precedence over either basis. */
export function lessonCoverage(
  plan: ObjectivePlan,
  bundles: readonly EvidenceBundle[],
  selected: readonly CuratedAtom[] | undefined,
  reviewed: readonly CriterionLink[],
) {
  const coverage = gradeCoverage(
    plan,
    bundles,
    selected ? [...selected] : undefined,
  );
  const facets = coverage.facets.map((f) => {
    const results = f.results.map((r) => {
      if (
        r.result.state === "conflicted" ||
        (r.result.state === "missing" && r.result.reason === "conflict")
      )
        return r;
      const links = reviewed.filter(
        (l) =>
          l.criterionId === r.criterionId &&
          l.basis === "reviewed" &&
          (!selected ||
            selected.some(
              (s) =>
                s.atom.id === l.atomId &&
                s.claims.some((c) => c.id === l.claimId) &&
                l.referenceIds.every((id) =>
                  s.evidence.some((e) => e.id === id),
                ),
            )),
      );
      if (!links.length) return r;
      const existing = r.result.state === "supported" ? r.result.links : [];
      const combined = [
        ...new Map(
          [...existing, ...links].map((l) => [JSON.stringify(l), l]),
        ).values(),
      ].slice(0, 50);
      const result: CriterionResult = { state: "supported", links: combined };
      return { ...r, result };
    });
    const states = results.map((r) => r.result.state);
    const state: Coverage["facets"][number]["state"] =
      states.includes("conflicted") ||
      results.some(
        (r) => r.result.state === "missing" && r.result.reason === "conflict",
      )
        ? "conflicted"
        : states.every((s) => s === "supported")
          ? "supported"
          : states.includes("supported")
            ? "partial"
            : states.includes("uncertain")
              ? "uncertain"
              : "missing";
    return { ...f, results, state };
  });
  return Coverage.parse({ ...coverage, facets });
}
