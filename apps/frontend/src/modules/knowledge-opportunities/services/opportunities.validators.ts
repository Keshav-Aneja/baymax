import {
  LearningPlan,
  KnowledgeOpportunity,
  OpportunityBuildResult,
} from "@baymax/contracts/knowledge-opportunities";
export const validatePlans = (input: unknown) =>
  LearningPlan.array().parse(input);
export const validateBank = (input: unknown) =>
  KnowledgeOpportunity.array().parse(input);
export const validateBankBuild = (input: unknown) =>
  OpportunityBuildResult.parse(input);
