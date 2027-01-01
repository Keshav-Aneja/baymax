import type { KnowledgeOpportunity } from "@baymax/contracts/knowledge-opportunities";
export interface OpportunityRepository {
  opportunities(userId: string): Promise<KnowledgeOpportunity[]>;
  findOpportunity(
    userId: string,
    id: string,
  ): Promise<KnowledgeOpportunity | undefined>;
  saveOpportunity(item: KnowledgeOpportunity): Promise<void>;
}
