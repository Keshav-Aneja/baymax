import type {
  ResearchBrief,
  ResearchRun,
  RetrievedDocument,
  InvestigatedVersion,
} from "@baymax/contracts/research-curation";

export const versionKey = (version: InvestigatedVersion) =>
  version.documentId + ":" + version.documentVersion;
export const retrievedVersion = (
  item: RetrievedDocument,
): InvestigatedVersion => ({
  documentId: item.document.id,
  documentVersion: item.document.version,
});

/** Fixed initial ceiling, calculated from the pinned run envelope and dependency-ordered plan. */
export function initialQuestionAllocation(
  run: ResearchRun,
  brief: ResearchBrief,
) {
  const { maxDocuments, maxIterations } = run.budget;
  const repairDocuments =
    run.depth === "deep" ? 3 : run.depth === "standard" ? 2 : 0;
  const repairIterations =
    run.depth === "deep" ? 2 : run.depth === "standard" ? 1 : 0;
  const canRepair = maxDocuments >= 2 && maxIterations >= 2;
  const docs =
    maxDocuments -
    (canRepair ? Math.min(repairDocuments, maxDocuments - 1) : 0);
  const iterations =
    maxIterations -
    (canRepair ? Math.min(repairIterations, maxIterations - 1) : 0);
  const ordered: string[] = [];
  const remaining = [...brief.plan.questions];
  while (remaining.length) {
    const index = remaining.findIndex((q) =>
      q.dependsOn.every((id) => ordered.includes(id)),
    );
    if (index < 0) break;
    const q = remaining.splice(index, 1)[0];
    if (q) ordered.push(q.id);
  }
  const count = Math.min(ordered.length, docs, iterations);
  const perQuestion = run.depth === "deep" ? 4 : 3;
  const result = new Map<string, number>();
  if (count <= 0) return result;
  for (const [index, id] of ordered.slice(0, count).entries()) {
    result.set(
      id,
      Math.min(
        perQuestion,
        Math.floor(docs / count) + (index < docs % count ? 1 : 0),
      ),
    );
  }
  return result;
}

export type QuestionPool = {
  questionId: string;
  limit: number;
  documents: readonly RetrievedDocument[];
};

/**
 * Stable question-order round robin. Prefer unused versions globally, but
 * when only already-admitted matching versions exist, share them without
 * charging duplicate evidence slots. Every link is still question-specific.
 */
export function allocateQuestionDocuments(
  pools: readonly QuestionPool[],
  already: readonly InvestigatedVersion[],
) {
  const charged = new Set(already.map(versionKey));
  const items = pools.map((pool) => ({
    id: pool.questionId,
    limit: pool.limit,
    pool: pool.documents,
    chosen: [] as RetrievedDocument[],
    local: new Set<string>(),
  }));
  const newly: InvestigatedVersion[] = [];
  let advanced = true;
  while (advanced) {
    advanced = false;
    for (const item of items) {
      if (item.chosen.length >= item.limit) continue;
      const unused = item.pool.find(
        (doc) =>
          !item.local.has(versionKey(retrievedVersion(doc))) &&
          !charged.has(versionKey(retrievedVersion(doc))),
      );
      const candidate =
        unused ??
        item.pool.find(
          (doc) => !item.local.has(versionKey(retrievedVersion(doc))),
        );
      if (!candidate) continue;
      const version = retrievedVersion(candidate);
      const key = versionKey(version);
      item.chosen.push(candidate);
      item.local.add(key);
      if (!charged.has(key)) {
        charged.add(key);
        newly.push(version);
      }
      advanced = true;
    }
  }
  return {
    documents: new Map(items.map((item) => [item.id, item.chosen])),
    newly,
  };
}
