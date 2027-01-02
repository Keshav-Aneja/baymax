import type {
  KnowledgePackage,
  ResearchMemoryEntry,
} from "@baymax/contracts/research-curation";
import { evidenceId, normalizeAssertion } from "../evidence/passages.policy.ts";

export function memoryEntries(
  value: KnowledgePackage,
  at: string,
): ResearchMemoryEntry[] {
  if (value.quality !== "qualified") return [];
  const entries = new Map<string, ResearchMemoryEntry>();
  for (const item of value.sequence)
    for (const claim of item.claims) {
      if (claim.kind !== "factual" || claim.scope !== "source-reported")
        continue;
      for (const ref of item.evidence.filter(
        (ref) => ref.claimId === claim.id && ref.relationship === "supports",
      )) {
        const original = item.passages.find((p) => p.id === ref.passageId);
        if (
          !original ||
          original.quarantined ||
          original.field !== "description" ||
          (original.scope !== "public" &&
            original.scope !== "user:" + value.userId) ||
          normalizeAssertion(original.text) !==
            normalizeAssertion(claim.statement)
        )
          continue;
        // Public reuse includes neutral document content only, never profile, package, source-account or run IDs.
        const scope =
          original.scope === "public" ? "public" : "user:" + value.userId;
        const passage = {
          id: original.id,
          documentId: original.documentId,
          documentVersion: original.documentVersion,
          scope: original.scope,
          field: original.field,
          start: original.start,
          end: original.end,
          text: original.text,
          canonicalUrl: original.canonicalUrl,
          documentType: original.documentType,
          ...(original.locator ? { locator: original.locator } : {}),
        };
        const id = evidenceId("memory", [
          scope,
          passage.documentId,
          normalizeAssertion(passage.text),
        ]);
        const days =
          passage.documentType === "documentation"
            ? 30
            : passage.documentType === "research_paper"
              ? 180
              : 90;
        entries.set(id + ":" + passage.documentVersion, {
          id,
          version: passage.documentVersion,
          scope,
          assertion: passage.text,
          passage,
          status: "active",
          reviewAfter: new Date(Date.parse(at) + days * 86400000).toISOString(),
          recordedAt: at,
          epistemicStatus: "source-reported",
        });
      }
    }
  return [...entries.values()];
}
