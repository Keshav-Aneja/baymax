import {
  CandidateDecision,
  MonitoringDecision,
  SourceEvaluationInput,
} from "@baymax/contracts/knowledge-opportunities";
export const candidateDecision = (input: unknown) =>
  CandidateDecision.parse(input);
export const monitoringDecision = (input: unknown) =>
  MonitoringDecision.parse(input);
export const evaluationInput = (input: unknown) =>
  SourceEvaluationInput.parse(input);
