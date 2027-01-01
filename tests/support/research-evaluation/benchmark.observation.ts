import type {
  Document,
  DiscoveryRun,
  KnowledgeOpportunity,
} from "@baymax/contracts/knowledge-opportunities";
import type {
  CanonicalSynthesis,
  EvidenceBundle,
  GapReport,
  Investigation,
  KnowledgePackage,
  ResearchCycle,
  ResearchHandoff,
} from "@baymax/contracts/research-curation";

export interface RunObservation {
  readonly investigation: Investigation;
  readonly evidence: EvidenceBundle | null;
  readonly synthesis: CanonicalSynthesis | null;
  readonly gaps: GapReport | null;
  readonly package: KnowledgePackage | null;
  readonly handoff: ResearchHandoff | null;
}
export interface CaseObservation {
  readonly documents: readonly Document[];
  readonly discovery: DiscoveryRun;
  readonly opportunities: readonly KnowledgeOpportunity[];
  readonly cycle: ResearchCycle;
  readonly runs: readonly RunObservation[];
  readonly outboundAttempts: number;
  readonly elapsedMs: number;
}
