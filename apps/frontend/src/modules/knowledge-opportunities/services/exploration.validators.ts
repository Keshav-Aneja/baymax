import { ExplorationHypothesis } from "@baymax/contracts/knowledge-opportunities";
export const validateHypotheses = (input: unknown) =>
  ExplorationHypothesis.array().parse(input);
