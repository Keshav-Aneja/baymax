import type {
  DiscoveryRun,
  DiscoveryRunMetrics,
  KnowledgeOpportunity,
  OpportunityFeedback,
  DiscoveryEvaluation,
  Source,
  IngestionRun,
} from "@baymax/contracts/knowledge-opportunities";
export const emptyMetrics = (): DiscoveryRunMetrics => ({
  sourcePolls: 0,
  sourceFailures: 0,
  inserted: 0,
  revised: 0,
  unchanged: 0,
  queries: 0,
  externalQueries: 0,
  modelCalls: 0,
  opportunities: 0,
  qualified: 0,
  distinctDocuments: 0,
  distinctSources: 0,
  plannedMinutes: 0,
  explorationMinutes: 0,
  qualificationRate: 0,
});
export function dueSources(
  sources: readonly Source[],
  at: string,
  limit: number,
): Source[] {
  return sources
    .filter(
      (s) =>
        s.definition.kind !== "manual" &&
        s.definition.kind !== "gateway" &&
        !(s.definition.kind === "crossref" && s.definition.targeted) &&
        (s.status === "active" || s.status === "trial") &&
        (!s.nextSyncAt || Date.parse(s.nextSyncAt) <= Date.parse(at)),
    )
    .sort(
      (a, b) =>
        (a.nextSyncAt ?? a.createdAt).localeCompare(
          b.nextSyncAt ?? b.createdAt,
        ) || a.id.localeCompare(b.id),
    )
    .slice(0, limit);
}
export function recordIngestion(
  run: DiscoveryRun,
  ingestion: IngestionRun,
): void {
  run.sourceRunIds.push(ingestion.id);
  run.metrics.inserted += ingestion.inserted;
  run.metrics.revised += ingestion.revised;
  run.metrics.unchanged += ingestion.unchanged;
  if (ingestion.status === "failed") {
    run.metrics.sourceFailures++;
    run.errors.push({
      stage: "source-sync",
      code: ingestion.error ?? "failed",
    });
  }
}
export function recordOpportunities(
  run: DiscoveryRun,
  items: readonly KnowledgeOpportunity[],
  eligibleIds: ReadonlySet<string>,
): void {
  const qualified = items.filter(
    (item) =>
      eligibleIds.has(item.id) &&
      (item.status === "qualified" || item.status === "deferred"),
  );
  run.opportunityIds = [...new Set(items.map((item) => item.id))];
  run.qualifiedOpportunityIds = qualified.map((item) => item.id);
  run.metrics.opportunities = run.opportunityIds.length;
  run.metrics.qualified = qualified.length;
  run.metrics.distinctDocuments = new Set(
    qualified.flatMap((item) => item.candidateDocumentIds),
  ).size;
  run.metrics.distinctSources = new Set(
    qualified.flatMap((item) => item.candidates.flatMap((c) => c.sourceIds)),
  ).size;
  run.metrics.qualificationRate = items.length
    ? qualified.length / items.length
    : 0;
}
export function evaluateDiscovery(
  items: readonly KnowledgeOpportunity[],
  feedback: readonly OpportunityFeedback[],
): DiscoveryEvaluation {
  const sources = new Map<string, DiscoveryEvaluation["sourceYield"][number]>();
  function source(id: string) {
    let result = sources.get(id);
    if (!result) {
      result = {
        sourceId: id,
        qualifiedOpportunities: 0,
        useful: 0,
        notUseful: 0,
      };
      sources.set(id, result);
    }
    return result;
  }
  for (const item of items.filter(
    (i) =>
      i.candidates.length &&
      i.status !== "discovered" &&
      i.status !== "expired",
  )) {
    for (const id of new Set(item.candidates.flatMap((c) => c.sourceIds)))
      source(id).qualifiedOpportunities++;
  }
  for (const entry of feedback) {
    for (const id of new Set(entry.sourceIds)) {
      const metric = source(id);
      if (entry.rating === "useful") metric.useful++;
      else metric.notUseful++;
    }
  }
  return {
    feedbackCount: feedback.length,
    usefulCount: feedback.filter((f) => f.rating === "useful").length,
    sourceYield: [...sources.values()].sort((a, b) =>
      a.sourceId.localeCompare(b.sourceId),
    ),
  };
}
export function retrievalMetrics(
  retrieved: readonly string[],
  relevant: readonly string[],
) {
  const predicted = new Set(retrieved),
    expected = new Set(relevant);
  const matches = [...predicted].filter((id) => expected.has(id)).length;
  return {
    precision: predicted.size ? matches / predicted.size : 0,
    recall: expected.size ? matches / expected.size : 0,
  };
}
