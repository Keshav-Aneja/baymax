import {
  DiscoveryRunRequest,
  OpportunityFeedbackInput,
} from "@baymax/contracts/knowledge-opportunities";
export const validateRun = (input: unknown) => DiscoveryRunRequest.parse(input);
export const validateOpportunityFeedback = (input: unknown) =>
  OpportunityFeedbackInput.parse(input);
