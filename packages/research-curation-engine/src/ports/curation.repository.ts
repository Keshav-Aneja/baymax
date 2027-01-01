import type { KnowledgePackage } from "@baymax/contracts/research-curation";
export interface CurationRepository {
  knowledgePackage(
    userId: string,
    runId: string,
  ): Promise<KnowledgePackage | undefined>;
  saveKnowledgePackage(value: KnowledgePackage): Promise<void>;
}
