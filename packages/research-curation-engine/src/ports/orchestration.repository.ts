import type {
  ResearchCycle,
  RecordedResearchFeedback,
} from "@baymax/contracts/research-curation";
export interface OrchestrationRepository {
  cycle(userId: string, id: string): Promise<ResearchCycle | undefined>;
  cycles(userId: string): Promise<ResearchCycle[]>;
  saveCycle(value: ResearchCycle): Promise<void>;
  claimCycleLease(
    userId: string,
    cycleId: string,
    leaseId: string,
    at: string,
    expiresAt: string,
  ): Promise<boolean>;
  ownsCycleLease(
    userId: string,
    cycleId: string,
    leaseId: string,
    at: string,
  ): Promise<boolean>;
  releaseCycleLease(
    userId: string,
    cycleId: string,
    leaseId: string,
  ): Promise<void>;
  feedback(userId: string): Promise<RecordedResearchFeedback[]>;
  saveFeedback(value: RecordedResearchFeedback): Promise<void>;
}
