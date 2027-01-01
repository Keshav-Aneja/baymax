import type {
  DiscoveryRun,
  OpportunityFeedback,
} from "@baymax/contracts/knowledge-opportunities";
export interface OrchestrationRepository {
  claimDiscoveryRun(run: DiscoveryRun): void;
  finishDiscoveryRun(run: DiscoveryRun): void;
  discoveryRuns(userId: string): DiscoveryRun[];
  saveOpportunityFeedback(feedback: OpportunityFeedback): void;
  opportunityFeedback(userId: string): OpportunityFeedback[];
}
