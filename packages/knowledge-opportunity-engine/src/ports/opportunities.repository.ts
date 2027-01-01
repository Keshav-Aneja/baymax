import type { KnowledgeOpportunity } from "@baymax/contracts/knowledge-opportunities";
export interface OpportunityRepository {
  opportunities(userId: string): KnowledgeOpportunity[];
  findOpportunity(userId: string, id: string): KnowledgeOpportunity | undefined;
  saveOpportunity(item: KnowledgeOpportunity): void;
}
