import type { EvidenceBundle } from "@baymax/contracts/research-curation";
import type { CaseObservation } from "./benchmark.observation.ts";
import { fixtureUrl, type BenchmarkCase } from "./benchmark.validators.ts";

function allBundles(observation: CaseObservation): EvidenceBundle[] {
  return observation.runs.flatMap((run) => [
    ...(run.evidence ? [run.evidence] : []),
    ...(run.gaps?.gaps.flatMap((gap) => (gap.followup ? [gap.followup] : [])) ??
      []),
  ]);
}

export function evaluationView(
  scenario: BenchmarkCase,
  observation: CaseObservation,
) {
  const byUrl = new Map(
    scenario.sources.map((source) => [
      fixtureUrl(scenario.id, source.id),
      source,
    ]),
  );
  return viewWithSources(byUrl, observation);
}

export function viewWithSources(
  byUrl: Map<string, BenchmarkCase["sources"][number]>,
  observation: CaseObservation,
) {
  const documents = new Map(observation.documents.map((doc) => [doc.id, doc]));
  const bundles = allBundles(observation);
  const retrieved = new Set(
    observation.runs.flatMap((run) =>
      run.investigation.results.flatMap((question) =>
        question.documents.map((item) => item.document.content.canonicalUrl),
      ),
    ),
  );
  for (const bundle of bundles)
    for (const passage of bundle.passages) retrieved.add(passage.canonicalUrl);
  const candidateUrls = new Set(
    observation.opportunities.flatMap((opp) =>
      opp.candidates.map(
        (candidate) =>
          documents.get(candidate.documentId)?.content.canonicalUrl ??
          "unknown",
      ),
    ),
  );
  const selected = observation.runs.flatMap((run) =>
    run.handoff?.ready ? (run.handoff.package?.sequence ?? []) : [],
  );
  const uniqueClaims = new Map(
    selected.flatMap((item) =>
      item.claims.map((claim) => [claim.id, claim] as const),
    ),
  );
  const selectedClaims = [...uniqueClaims.values()];
  const evidenceClaims = bundles.flatMap((bundle) => bundle.claims);
  const passages = bundles.flatMap((bundle) => bundle.passages);
  return {
    byUrl,
    documents,
    bundles,
    retrieved,
    candidateUrls,
    selected,
    selectedClaims,
    evidenceClaims,
    passages,
  };
}
export type EvaluationView = ReturnType<typeof evaluationView>;
