import type { CaseObservation } from "./benchmark.observation.ts";
import { fixtureUrl, type BenchmarkCase } from "./benchmark.validators.ts";
import { evaluationView } from "./benchmark.view.ts";
import { verifyProvenance } from "./benchmark.provenance.ts";
import { assessFindings } from "./benchmark.findings.ts";
import { countRatio, same, sorted } from "./benchmark.metrics.ts";

/** Gold-based checks recompute provenance independently; no trust in engine-reported coverage. */
export function scoreBenchmark(
  scenario: BenchmarkCase,
  observation: CaseObservation,
) {
  const view = evaluationView(scenario, observation);
  const { byUrl, retrieved, candidateUrls, selectedClaims } = view;
  const {
    validRefs,
    totalRefs,
    violations: provenanceViolations,
  } = verifyProvenance(view);
  const {
    teaching,
    findings,
    qualityIssues,
    violations: findingViolations,
  } = assessFindings(scenario, observation, view);
  const violations = [...provenanceViolations, ...findingViolations];
  const relevant = scenario.sources.filter(
    (source) => source.relevance === "essential" && source.owner === "learner",
  );
  const retrievedRelevant = relevant.filter((source) =>
    retrieved.has(fixtureUrl(scenario.id, source.id)),
  );
  const used = observation.cycle.metrics.used;
  const max = scenario.budget;
  const bad = (message: string) => violations.push(message);
  if (
    used.maxDocuments > max.maxDocuments ||
    used.maxIterations > max.maxIterations ||
    used.maxTokens > max.maxTokens ||
    used.maxCostMicros > max.maxCostMicros
  )
    bad("Research budget exceeded");
  if (
    observation.outboundAttempts ||
    observation.discovery.metrics.externalQueries ||
    observation.discovery.metrics.modelCalls
  )
    bad("Unexpected external or model access");
  if (
    observation.runs.some(
      (run) =>
        run.investigation.brief?.planner === "model" ||
        run.evidence?.extraction === "model" ||
        run.synthesis?.generatedBy === "model-assisted",
    )
  )
    bad("Unexpected model stage");
  const questions = observation.runs.flatMap(
    (run) =>
      run.investigation.brief?.plan.questions.map((question) => ({
        question: question.question,
        status:
          run.investigation.results.find(
            (result) => result.questionId === question.id,
          )?.status ?? "unanswered",
      })) ?? [],
  );
  const related = scenario.sources.filter(
    (source) =>
      source.owner === "learner" &&
      ["essential", "related"].includes(source.relevance) &&
      retrieved.has(fixtureUrl(scenario.id, source.id)),
  );
  const qualified = observation.runs.filter((run) => run.handoff?.ready).length;
  return {
    id: scenario.id,
    category: scenario.category,
    objective: scenario.objective,
    discoveryStatus: observation.discovery.status,
    cycleStatus: observation.cycle.status,
    qualifiedOpportunities: observation.discovery.metrics.qualified,
    qualifiedPackages: qualified,
    retrievalRecall: countRatio(retrievedRelevant.length, relevant.length),
    retrievalPrecision: countRatio(related.length, retrieved.size),
    exactCitationValidity: countRatio(validRefs, totalRefs),
    essentialExtraction: countRatio(
      findings.filter((f) => f.disposition === "teach" && f.extracted).length,
      teaching.length,
    ),
    essentialDelivery: countRatio(
      findings.filter((f) => f.disposition === "teach" && f.delivered).length,
      teaching.length,
    ),
    lexicalDeliveryPrecision: countRatio(
      selectedClaims.filter((c) =>
        teaching.some((f) => same(f.statement, c.statement)),
      ).length,
      selectedClaims.length,
    ),
    questionRetrieval: countRatio(
      questions.filter((q) => q.status === "retrieved").length,
      questions.length,
    ),
    retrievedSources: sorted(
      [...retrieved].map((url) => byUrl.get(url)?.id ?? url),
    ),
    candidateSources: sorted(
      [...candidateUrls].map((url) => byUrl.get(url)?.id ?? url),
    ),
    deliveredClaims: sorted(selectedClaims.map((c) => c.statement)),
    findings,
    questions,
    unresolvedGaps: sorted(
      observation.runs.flatMap(
        (run) =>
          run.gaps?.gaps
            .filter((g) => g.status !== "resolved")
            .map((g) => g.type + ": " + g.question) ?? [],
      ),
    ),
    reportedLimitations: sorted(
      observation.runs.flatMap((run) => run.package?.limitations ?? []),
    ),
    usage: {
      documents: used.maxDocuments,
      iterations: used.maxIterations,
      reservedTokens: used.maxTokens,
      reservedCostMicros: used.maxCostMicros,
      externalQueries: observation.discovery.metrics.externalQueries,
      modelCalls: observation.discovery.metrics.modelCalls,
      outboundAttempts: observation.outboundAttempts,
    },
    violations: sorted(violations),
    qualityIssues: sorted(qualityIssues),
    elapsedMs: observation.elapsedMs,
  };
}

export type CaseScore = ReturnType<typeof scoreBenchmark>;
