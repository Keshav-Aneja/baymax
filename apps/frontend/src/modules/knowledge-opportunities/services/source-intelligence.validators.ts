import {
  SourceCandidate,
  SourceEvaluation,
} from "@baymax/contracts/knowledge-opportunities";
export const validateCandidates = (input: unknown) =>
  SourceCandidate.array().parse(input);
export const validateEvaluation = (input: unknown) =>
  SourceEvaluation.parse(input);
