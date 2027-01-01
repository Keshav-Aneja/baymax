import type { Document } from "@baymax/contracts/knowledge-opportunities";
import { hasUsableDescription } from "@baymax/contracts/knowledge-opportunities/evidence-text";

export type EvidenceEligibility =
  | {
      kind: "lead";
      reason:
        "discovery-only" | "no-usable-description" | "no-provenance" | "rights";
    }
  | {
      kind: "candidate";
      documentId: string;
      documentVersion: number;
      sourceIds: readonly string[];
    };

export function classifyEvidence(
  document: Document,
  sourceIds: readonly string[],
  permittedUse: boolean,
): EvidenceEligibility {
  if (!permittedUse || document.content.access === "restricted")
    return { kind: "lead", reason: "rights" };
  if (document.content.discoveryOnly)
    return { kind: "lead", reason: "discovery-only" };
  if (!sourceIds.length) return { kind: "lead", reason: "no-provenance" };
  if (!hasUsableDescription(document.content.description))
    return { kind: "lead", reason: "no-usable-description" };
  return {
    kind: "candidate",
    documentId: document.id,
    documentVersion: document.version,
    sourceIds,
  };
}
