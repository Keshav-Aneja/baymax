import type {
  DiscoveryRun,
  OpportunityFeedback,
} from "@baymax/contracts/knowledge-opportunities";
export interface OrchestrationRepository {
  claimDiscoveryRun(run: DiscoveryRun): Promise<void>;
  finishDiscoveryRun(run: DiscoveryRun): Promise<void>;
  discoveryRuns(userId: string): Promise<DiscoveryRun[]>;
  saveOpportunityFeedback(feedback: OpportunityFeedback): Promise<void>;
  opportunityFeedback(userId: string): Promise<OpportunityFeedback[]>;
}
