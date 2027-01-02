import type { CurriculumRepository } from "./curriculum.ts";
import type { RoutingRepository } from "./tool-routing.repository.ts";
import type { EmergingRepository } from "./emerging.repository.ts";
import type { AcquisitionRepository } from "./acquisition.repository.ts";
import type { ScholarlyRepository } from "./scholarly.repository.ts";
import type { OrchestrationRepository } from "./orchestration.repository.ts";
import type { OpportunityRepository } from "./opportunities.repository.ts";
import { Context } from "effect";
import type {
  Document,
  EmbeddingVector,
  IngestionRun,
  Source,
} from "@baymax/contracts/knowledge-opportunities";

import type { ExplorationRepository } from "./exploration.repository.ts";
import type { LearningRepository } from "./learning.repository.ts";
import type { SourceIntelligenceRepository } from "./source-intelligence.repository.ts";

export type ChangeCount = "inserted" | "revised" | "unchanged";
export interface KnowledgeRepository
  extends
    ScholarlyRepository,
    AcquisitionRepository,
    EmergingRepository,
    RoutingRepository,
    SourceIntelligenceRepository,
    LearningRepository,
    CurriculumRepository,
    ExplorationRepository,
    OpportunityRepository,
    OrchestrationRepository {
  transaction<A>(
    work: (repository: KnowledgeRepository) => Promise<A>,
  ): Promise<A>;
  registerSource(userId: string, source: Source): Promise<Source>;
  listSources(userId: string): Promise<Source[]>;
  findSource(userId: string, id: string): Promise<Source | undefined>;
  updateSource(source: Source): Promise<void>;
  claimRun(run: IngestionRun): Promise<void>;
  finishRun(run: IngestionRun): Promise<void>;
  runs(userId: string, sourceId: string): Promise<IngestionRun[]>;
  saveDocument(
    document: Document,
  ): Promise<{ documentId: string; change: ChangeCount }>;
  fullText(
    userId: string,
    expression: string,
    limit: number,
    evidenceOnly?: boolean,
  ): Promise<Document[]>;
  saveEmbedding(
    userId: string,
    documentId: string,
    documentVersion: number,
    embedding: EmbeddingVector,
  ): Promise<boolean>;
  semanticSearch(
    userId: string,
    embedding: EmbeddingVector,
    limit: number,
    evidenceOnly?: boolean,
  ): Promise<{ document: Document; distance: number }[]>;
  provenance(userId: string, documentId: string): Promise<string[]>;
  relatedDocuments(userId: string, document: Document): Promise<string[]>;
  documents(
    userId: string,
    limit: number,
    evidenceOnly?: boolean,
  ): Promise<Document[]>;
  documentVersions(userId: string, id: string): Promise<Document[]>;
}
export class KnowledgeStore extends Context.Tag("@baymax/KnowledgeStore")<
  KnowledgeStore,
  KnowledgeRepository
>() {}
