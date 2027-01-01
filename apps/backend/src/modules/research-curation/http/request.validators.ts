import { z } from "zod";
import { Id } from "@baymax/contracts/user-preference-engine";
import {
  InvestigationRequest,
  EvidenceRequest,
  SynthesisRequest,
  GapResolutionRequest,
  RankRequest,
  CurationRequest,
  MemorySearchRequest,
  ResearchCycleRequest,
  ResearchFeedback,
} from "@baymax/contracts/research-curation";
export const validateRankRequest = (input: unknown) => RankRequest.parse(input);
const runParams = z.object({ id: Id });
export const validateRunParams = (input: unknown) => runParams.parse(input);

export const validateInvestigation = (input: unknown) =>
  InvestigationRequest.parse(input);

export const validateEvidence = (input: unknown) =>
  EvidenceRequest.parse(input);

export const validateSynthesis = (input: unknown) =>
  SynthesisRequest.parse(input);

export const validateGapResolution = (input: unknown) =>
  GapResolutionRequest.parse(input);

export const validateCuration = (input: unknown) =>
  CurationRequest.parse(input);

export const validateMemorySearch = (input: unknown) =>
  MemorySearchRequest.parse(input);

export const validateResearchCycle = (input: unknown) =>
  ResearchCycleRequest.parse(input);
export const validateResearchFeedback = (input: unknown) =>
  ResearchFeedback.parse(input);

const lessonHandoffRequest = z.object({}).strict();
export const validateLessonHandoff = (input: unknown) =>
  lessonHandoffRequest.parse(input === undefined ? {} : input);
