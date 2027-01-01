import type { OrchestrationRepository } from "./orchestration.repository.ts";
import type { OpportunityRepository } from "./opportunities.repository.ts";
import { Context } from "effect";
import type {
  Document,
  IngestionRun,
  Source,
} from "@baymax/contracts/knowledge-opportunities";

import type { ExplorationRepository } from "./exploration.repository.ts";
import type { LearningRepository } from "./learning.repository.ts";
import type { SourceIntelligenceRepository } from "./source-intelligence.repository.ts";

export type ChangeCount = "inserted" | "revised" | "unchanged";
export interface KnowledgeRepository
  extends
    SourceIntelligenceRepository,
    LearningRepository,
    ExplorationRepository,
    OpportunityRepository,
    OrchestrationRepository {
  transaction<A>(work: () => A extends PromiseLike<unknown> ? never : A): A;
  registerSource(userId: string, source: Source): Source;
  listSources(userId: string): Source[];
  findSource(userId: string, id: string): Source | undefined;
  updateSource(source: Source): void;
  claimRun(run: IngestionRun): void;
  finishRun(run: IngestionRun): void;
  runs(userId: string, sourceId: string): IngestionRun[];
  saveDocument(document: Document): { documentId: string; change: ChangeCount };
  fullText(userId: string, expression: string, limit: number): Document[];
  provenance(userId: string, documentId: string): string[];
  relatedDocuments(userId: string, document: Document): string[];
  documents(userId: string, limit: number): Document[];
  documentVersions(userId: string, id: string): Document[];
}
export class KnowledgeStore extends Context.Tag("@baymax/KnowledgeStore")<
  KnowledgeStore,
  KnowledgeRepository
>() {}
