import type {
  KnowledgePackage,
  RunDecision,
} from "@baymax/contracts/research-curation";
export interface CurationRepository {
  knowledgePackage(
    userId: string,
    runId: string,
  ): Promise<KnowledgePackage | undefined>;
  saveKnowledgePackage(value: KnowledgePackage): Promise<void>;
  lessonDecisions(userId: string, runId: string): Promise<RunDecision[]>;
  saveLessonDecisions(
    value: KnowledgePackage,
    decisions: readonly RunDecision[],
  ): Promise<void>;
}
