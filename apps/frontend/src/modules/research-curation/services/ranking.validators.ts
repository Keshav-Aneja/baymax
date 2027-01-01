import {
  CanonicalSynthesis,
  EvidenceBundle,
  Investigation,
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
