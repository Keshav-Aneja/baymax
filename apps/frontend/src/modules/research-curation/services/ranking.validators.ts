import {
  CanonicalSynthesis,
  EvidenceBundle,
  Investigation,
  GapReport,
  KnowledgePackage,
  MemoryReport,
  PackageFreshness,
  ResearchCycle,
  ResearchHandoff,
  ResearchEvaluation,
  RankingBatch,
  RankingResult,
  ResearchRun,
} from "@baymax/contracts/research-curation";
export const validateRankingResult = (data: unknown) =>
  RankingResult.parse(data);
export const validateRankingBatches = (data: unknown) =>
  RankingBatch.array().parse(data);
export const validateResearchRuns = (data: unknown) =>
  ResearchRun.array().parse(data);

export const validateInvestigation = (data: unknown) =>
  Investigation.parse(data);

export const validateEvidenceBundle = (data: unknown) =>
  EvidenceBundle.nullable().parse(data);

export const validateSynthesis = (data: unknown) =>
  CanonicalSynthesis.nullable().parse(data);

export const validateGapReport = (data: unknown) =>
  GapReport.nullable().parse(data);

export const validateKnowledgePackage = (data: unknown) =>
  KnowledgePackage.nullable().parse(data);

export const validateMemoryReport = (data: unknown) => MemoryReport.parse(data);
export const validatePackageFreshness = (data: unknown) =>
  PackageFreshness.parse(data);

export const validateResearchCycle = (data: unknown) =>
  ResearchCycle.parse(data);
export const validateResearchHandoff = (data: unknown) =>
  ResearchHandoff.parse(data);
export const validateResearchEvaluation = (data: unknown) =>
  ResearchEvaluation.parse(data);

export const validateResearchCycles = (data: unknown) =>
  ResearchCycle.array().parse(data);
