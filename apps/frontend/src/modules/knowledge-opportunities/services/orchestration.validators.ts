import {
  DiscoveryRun,
  DiscoveryEvaluation,
} from "@baymax/contracts/knowledge-opportunities";
export const validateDiscoveryRun = (input: unknown) =>
  DiscoveryRun.parse(input);
export const validateDiscoveryEvaluation = (input: unknown) =>
  DiscoveryEvaluation.parse(input);
