import {
  BuildOpportunityRequest,
  DirectOpportunityInput,
  OpportunityTransition,
} from "@baymax/contracts/knowledge-opportunities";
export const validateBankBuild = (input: unknown) =>
  BuildOpportunityRequest.parse(input);
export const validateDirectOpportunity = (input: unknown) =>
  DirectOpportunityInput.parse(input);
export const validateTransition = (input: unknown) =>
  OpportunityTransition.parse(input);
