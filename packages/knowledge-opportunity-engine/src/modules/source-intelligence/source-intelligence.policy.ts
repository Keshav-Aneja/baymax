import { createHash } from "node:crypto";
import type {
  Document,
  IngestionRun,
  SourceCandidate,
  SourceEvaluation,
  SourceEvaluationInput,
} from "@baymax/contracts/knowledge-opportunities";
import { tokens } from "../discovery/discovery.policy.ts";

export function discoverCandidates(
  userId: string,
  documents: readonly Document[],
  at: string,
): SourceCandidate[] {
  const candidates = new Map<string, SourceCandidate>();
  for (const document of documents) {
    const ownOrigin = new URL(document.content.canonicalUrl).origin;
    for (const reference of document.content.references) {
      const origin = new URL(reference).origin;
      if (origin === ownOrigin || !origin.startsWith("https://")) continue;
      let candidate = candidates.get(origin);
      if (!candidate) {
        if (candidates.size >= 100) continue;
        candidate = {
          id:
            "candidate-" +
            createHash("sha256")
              .update(userId + ":" + origin)
              .digest("hex")
              .slice(0, 32),
          userId,
          origin,
          evidence: [],
          status: "candidate",
          discoveredAt: at,
        };
        candidates.set(origin, candidate);
      }
      if (
        candidate.evidence.length < 30 &&
        !candidate.evidence.some(
          (e) => e.documentId === document.id && e.reference === reference,
        )
      ) {
        candidate.evidence.push({
          documentId: document.id,
          documentVersion: document.version,
          reference,
        });
      }
    }
  }
  return [...candidates.values()].sort((a, b) =>
    a.origin.localeCompare(b.origin),
  );
}

export function evaluateSource(
  input: SourceEvaluationInput,
  documents: readonly Document[],
  runs: readonly IngestionRun[],
  at: string,
): SourceEvaluation {
  const query = tokens(input.topic);
  const relevant = documents.filter((doc) => {
    const words = new Set(
      tokens(doc.content.title + " " + (doc.content.description ?? "")),
    );
    return query.length > 0 && query.every((token) => words.has(token));
  });
  return {
    sourceId: input.sourceId,
    topic: input.topic,
    evaluatedAt: at,
    sampleSize: documents.length,
    relevantDocuments: relevant.length,
    citedDocuments: relevant.filter((doc) => doc.content.references.length > 0)
      .length,
    primaryTypeDocuments: relevant.filter(
      (doc) =>
        doc.content.type === "documentation" ||
        doc.content.type === "research_paper",
    ).length,
    successfulRuns: runs.filter((run) => run.status === "succeeded").length,
    failedRuns: runs.filter((run) => run.status === "failed").length,
    evidence: relevant.map((doc) => ({
      documentId: doc.id,
      documentVersion: doc.version,
    })),
    confidence:
      relevant.length === 0
        ? "insufficient"
        : relevant.length < 5
          ? "limited"
          : "sampled",
    unverified: ["expertise", "accuracy", "originality", "educational-value"],
  };
}
const transitions: Record<
  SourceCandidate["status"],
  readonly SourceCandidate["status"][]
> = {
  candidate: ["trial", "rejected"],
  trial: ["active", "paused", "rejected"],
  active: ["paused", "rejected"],
  paused: ["trial", "active", "rejected"],
  rejected: [],
};
export function canTransition(
  from: SourceCandidate["status"],
  to: SourceCandidate["status"],
): boolean {
  return from === to || transitions[from].includes(to);
}
