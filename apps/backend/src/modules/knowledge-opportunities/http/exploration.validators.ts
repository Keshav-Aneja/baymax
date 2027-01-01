import {
  ExplorationRequest,
  HypothesisFeedback,
} from "@baymax/contracts/knowledge-opportunities";
export const validateExploration = (input: unknown) =>
  ExplorationRequest.parse(input);
export const validateFeedback = (input: unknown) =>
  HypothesisFeedback.parse(input);
