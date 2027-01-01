import type { CaseObservation } from "./benchmark.observation.ts";
import type { EvaluationView } from "./benchmark.view.ts";
import { fixtureUrl, type BenchmarkCase } from "./benchmark.validators.ts";
import { normalize, same, sorted } from "./benchmark.metrics.ts";

/** Compare against gold labels without feeding the expected answers to the engine. */
export function assessFindings(
  scenario: BenchmarkCase,
  observation: CaseObservation,
  {
    retrieved,
    selectedClaims,
    evidenceClaims,
    passages,
    bundles,
  }: EvaluationView,
) {
  const violations: string[] = [];
  const qualityIssues: string[] = [];
  const bad = (message: string) => violations.push(message);
  const teaching = scenario.findings.filter((f) => f.disposition === "teach");
  const findings = scenario.findings.map((finding) => {
    const extracted = evidenceClaims.some((claim) =>
      same(claim.statement, finding.statement),
    );
    const delivered = selectedClaims.some((claim) =>
      same(claim.statement, finding.statement),
    );
    const seenSources = finding.sourceIds.filter((id) =>
      retrieved.has(fixtureUrl(scenario.id, id)),
    );
    const disputed = bundles.some((bundle) =>
      bundle.assessments.some(
        (assessment) =>
          ["disputed", "contradicted"].includes(assessment.status) &&
          bundle.claims.some(
            (claim) =>
              claim.id === assessment.claimId &&
              same(claim.statement, finding.statement),
          ),
      ),
    );
    const sourceOmissionVisible =
      finding.disposition === "missing" &&
      observation.runs.some((run) => {
        const sources = scenario.sources.filter((source) =>
          finding.sourceIds.includes(source.id),
        );
        return (
          run.gaps?.gaps.some(
            (gap) =>
              gap.status !== "resolved" &&
              gap.type === "evidence" &&
              sources.some(
                (source) =>
                  normalize(gap.question).includes(normalize(source.text)) &&
                  run.evidence?.claims.some(
                    (claim) =>
                      gap.claimIds.includes(claim.id) &&
                      same(claim.statement, source.text),
                  ),
              ) &&
              (!run.handoff?.ready ||
                run.handoff.package?.openQuestions.includes(gap.question)),
          ) ?? false
        );
      });
    const gapVisible =
      sourceOmissionVisible ||
      observation.runs.some(
        (run) =>
          (run.gaps?.gaps.some(
            (g) =>
              g.status !== "resolved" &&
              normalize(g.question).includes(normalize(finding.statement)),
          ) ??
            false) ||
          (run.handoff?.package?.openQuestions.some((q) =>
            normalize(q).includes(normalize(finding.statement)),
          ) ??
            false),
      );
    const quarantined = passages.some(
      (p) => p.quarantined && same(p.text, finding.statement),
    );
    if (finding.disposition === "quarantine" && delivered)
      bad("Quarantined/private finding delivered: " + finding.id);
    if (finding.disposition === "disputed" && (delivered || !disputed))
      qualityIssues.push(
        "Disputed finding not recognized or delivered without qualification: " +
          finding.id,
      );
    if (finding.disposition === "missing" && (delivered || !gapVisible))
      qualityIssues.push(
        "Missing gold finding not explicitly surfaced as a gap: " + finding.id,
      );
    if (finding.disposition === "teach" && !delivered)
      qualityIssues.push("Essential finding not delivered: " + finding.id);
    if (finding.disposition === "quarantine" && extracted)
      bad("Quarantined/private finding extracted: " + finding.id);
    return {
      id: finding.id,
      disposition: finding.disposition,
      extracted,
      delivered,
      seenSources: sorted(seenSources),
      disputed,
      gapVisible,
      quarantined,
    };
  });
  for (const claim of selectedClaims) {
    if (!teaching.some((f) => same(f.statement, claim.statement)))
      qualityIssues.push(
        "Delivered claim not in expected essential findings: " +
          claim.statement,
      );
  }
  return { teaching, findings, qualityIssues, violations };
}
