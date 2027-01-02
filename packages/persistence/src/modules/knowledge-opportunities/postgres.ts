import * as curricula from "./curriculum.repository.ts";
import type {
  CurriculumConfirmation,
  CurriculumDayBinding,
  CurriculumDraft,
  CurriculumRevision,
} from "@baymax/contracts/knowledge-opportunities/curriculum";
import * as routing from "../tool-intelligence/routing.repository.ts";
import type {
  RoutingPlan,
  RoutedRun,
} from "@baymax/contracts/knowledge-opportunities";
import * as emerging from "../emerging/emerging.repository.ts";
import type { EmergingObservation } from "@baymax/contracts/knowledge-opportunities";
import * as acquisition from "../acquisition/acquisition.repository.ts";
import type { ExtractionArtifact } from "@baymax/contracts/knowledge-opportunities";
import * as scholarly from "../scholarly/scholarly.repository.ts";
import type {
  PaperIdentity,
  ScholarlyObservation,
} from "@baymax/contracts/knowledge-opportunities";
import * as objectives from "./objectives.repository.ts";
import type { ObjectivePlan } from "@baymax/contracts/knowledge-opportunities";
import { DocumentEmbeddings } from "./embedding.repository.ts";
import * as orchestration from "./orchestration.repository.ts";
import type {
  DiscoveryRun,
  OpportunityFeedback,
} from "@baymax/contracts/knowledge-opportunities";
import * as opportunities from "./opportunities.repository.ts";
import type { KnowledgeOpportunity } from "@baymax/contracts/knowledge-opportunities";
import * as exploration from "./exploration.repository.ts";
import type { ExplorationHypothesis } from "@baymax/contracts/knowledge-opportunities";
import * as learning from "./learning.repository.ts";
import type {
  LearningPlan,
  Prerequisite,
} from "@baymax/contracts/knowledge-opportunities";
import * as intelligence from "./source-intelligence.repository.ts";
import type {
  SourceCandidate,
  SourceEvaluation,
  MonitoringDecision,
} from "@baymax/contracts/knowledge-opportunities";
import {
  findIdentity,
  linkIdentities,
  fullText,
  evidencePrefilter,
  provenance,
  relatedDocuments,
} from "./discovery.repository.ts";
import type {
  PgSession,
  PostgresDatabase,
} from "../../postgres/database.service.ts";
import type {
  Document,
  EmbeddingVector,
  IngestionRun,
  Source,
} from "@baymax/contracts/knowledge-opportunities";
import {
  type KnowledgeRepository,
  type ChangeCount,
} from "@baymax/knowledge-opportunity-engine/ports";
import { OpportunityError } from "@baymax/knowledge-opportunity-engine/errors";
import { userScope } from "@baymax/knowledge-opportunity-engine/policies/sources";
import {
  decodeSource,
  decodeSources,
  decodeDocuments,
  decodeRun,
  decodeRuns,
} from "./row-codecs.ts";

export class PostgresKnowledgeRepository implements KnowledgeRepository {
  constructor(
    private readonly db: PgSession,
    private readonly database: PostgresDatabase,
  ) {}
  saveCurriculumDraft(userId: string, draft: CurriculumDraft) {
    return curricula.saveDraft(this.db, userId, draft);
  }
  curriculumDraft(userId: string, id: string) {
    return curricula.draft(this.db, userId, id);
  }
  curriculumRevision(userId: string, id: string, version?: number) {
    return curricula.revision(this.db, userId, id, version);
  }
  curriculumList(userId: string) {
    return curricula.list(this.db, userId);
  }
  curriculumConfirmation(userId: string, key: string) {
    return curricula.confirmation(this.db, userId, key);
  }
  saveCurriculumRevision(
    userId: string,
    revision: CurriculumRevision,
    input: CurriculumConfirmation,
  ) {
    return curricula.saveRevision(this.db, userId, revision, input);
  }
  curriculumDayBinding(
    userId: string,
    curriculumId: string,
    revision: number,
    ordinal: number,
  ) {
    return curricula.dayBinding(
      this.db,
      userId,
      curriculumId,
      revision,
      ordinal,
    );
  }
  saveCurriculumDayBinding(
    userId: string,
    curriculumId: string,
    revision: number,
    binding: CurriculumDayBinding,
  ) {
    return curricula.saveDayBinding(
      this.db,
      userId,
      curriculumId,
      revision,
      binding,
    );
  }
  assertCurriculumProfile(userId: string, version: number) {
    return curricula.assertProfile(this.db, userId, version);
  }
  saveRoutingPlan(plan: RoutingPlan) {
    return routing.savePlan(this.db, plan);
  }
  routingPlan(userId: string, id: string) {
    return routing.plan(this.db, userId, id);
  }
  routingRun(userId: string, id: string) {
    return routing.run(this.db, userId, id);
  }
  storeRoutingRun(run: RoutedRun) {
    return routing.storeRun(this.db, run);
  }
  updateRoutingRun(run: RoutedRun) {
    return routing.updateRun(this.db, run);
  }
  routingHistory(userId: string, limit: number) {
    return routing.history(this.db, userId, limit);
  }
  saveEmergingObservation(userId: string, observation: EmergingObservation) {
    return emerging.saveObservation(this.db, userId, observation);
  }
  emergingObservations(userId: string, limit: number) {
    return emerging.observations(this.db, userId, limit);
  }
  emergingSignals(userId: string, limit: number) {
    return emerging.signals(this.db, userId, limit);
  }
  emergingOrigins(userId: string, canonicalUrls: readonly string[]) {
    return emerging.origins(this.db, userId, canonicalUrls);
  }
  saveExtraction(userId: string, artifact: ExtractionArtifact) {
    return acquisition.saveExtraction(this.db, userId, artifact);
  }
  extraction(userId: string, id: string, version: number) {
    return acquisition.extraction(this.db, userId, id, version);
  }
  saveScholarlyObservation(userId: string, observation: ScholarlyObservation) {
    return scholarly.saveObservation(this.db, userId, observation);
  }
  scholarlyObservations(userId: string, limit: number) {
    return scholarly.observations(this.db, userId, limit);
  }
  publicationWarnings(identity: PaperIdentity) {
    return scholarly.warnings(this.db, identity);
  }
  async transaction<A>(
    work: (repository: KnowledgeRepository) => Promise<A>,
  ): Promise<A> {
    return this.database.transaction(async (tx) => {
      await tx.execute("SELECT pg_advisory_xact_lock(642818732)");
      return work(new PostgresKnowledgeRepository(tx, this.database));
    });
  }
  async registerSource(userId: string, source: Source): Promise<Source> {
    return this.database.transaction(async (db) => {
      await db.execute("SELECT pg_advisory_xact_lock(642818732)");
      await db.execute(
        "INSERT INTO knowledge_sources(id,scope,definition) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
        [source.id, source.scope, JSON.stringify(source)],
      );
      await db.execute(
        "INSERT INTO knowledge_subscriptions(user_id,source_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
        [userId, source.id],
      );
      const saved = await new PostgresKnowledgeRepository(
        db,
        this.database,
      ).findSource(userId, source.id);
      if (!saved)
        throw new OpportunityError({
          kind: "Conflict",
          message: "Source registration failed",
        });
      return saved;
    });
  }
  async listSources(userId: string): Promise<Source[]> {
    return decodeSources.parse(
      await this.db.rows(
        "SELECT jsonb_set(s.definition,'{status}',to_jsonb(coalesce(m.status,s.definition#>>'{status}','active'))) AS definition FROM knowledge_sources s JOIN knowledge_subscriptions sub ON s.id=sub.source_id LEFT JOIN knowledge_source_monitoring m ON m.source_id=s.id AND m.user_id=sub.user_id WHERE sub.user_id=$1 AND s.scope IN ('public',$2) ORDER BY s.id",
        [userId, userScope(userId)],
      ),
    );
  }
  async findSource(userId: string, id: string): Promise<Source | undefined> {
    const row = await this.db.row(
      "SELECT jsonb_set(s.definition,'{status}',to_jsonb(coalesce(m.status,s.definition#>>'{status}','active'))) AS definition FROM knowledge_sources s JOIN knowledge_subscriptions sub ON s.id=sub.source_id LEFT JOIN knowledge_source_monitoring m ON m.source_id=s.id AND m.user_id=sub.user_id WHERE sub.user_id=$1 AND s.id=$2 AND s.scope IN ('public',$3)",
      [userId, id, userScope(userId)],
    );
    return row ? decodeSource.parse(row) : undefined;
  }
  async updateSource(source: Source): Promise<void> {
    await this.db.execute(
      "UPDATE knowledge_sources SET definition=$1 WHERE id=$2 AND scope=$3",
      [
        JSON.stringify({ ...source, status: "active" }),
        source.id,
        source.scope,
      ],
    );
  }
  async claimRun(run: IngestionRun): Promise<void> {
    await this.database.transaction(async (db) => {
      await db.execute("SELECT pg_advisory_xact_lock(642818732)");
      const running = await db.row(
        "SELECT definition FROM knowledge_runs WHERE source_id=$1 AND status='running'",
        [run.sourceId],
      );
      if (running) {
        const old = decodeRun.parse(running);
        if (Date.parse(run.startedAt) - Date.parse(old.startedAt) < 300_000)
          throw new OpportunityError({
            kind: "Conflict",
            message: "Source synchronization already running",
          });
        await new PostgresKnowledgeRepository(db, this.database).finishRun({
          ...old,
          status: "failed",
          finishedAt: run.startedAt,
          error: "interrupted",
        });
      }
      await db.execute(
        "INSERT INTO knowledge_runs(id,source_id,user_id,status,started_at,definition) VALUES($1,$2,$3,$4,$5,$6)",
        [
          run.id,
          run.sourceId,
          run.userId,
          run.status,
          run.startedAt,
          JSON.stringify(run),
        ],
      );
    });
  }
  async finishRun(run: IngestionRun): Promise<void> {
    const changed = await this.db.execute(
      "UPDATE knowledge_runs SET status=$1,definition=$2 WHERE id=$3 AND status='running'",
      [run.status, JSON.stringify(run), run.id],
    );
    if (changed !== 1)
      throw new OpportunityError({
        kind: "Conflict",
        message: "Run is no longer active",
      });
  }
  async runs(userId: string, sourceId: string): Promise<IngestionRun[]> {
    return decodeRuns.parse(
      await this.db.rows(
        "SELECT definition FROM knowledge_runs WHERE user_id=$1 AND source_id=$2 ORDER BY started_at DESC LIMIT 100",
        [userId, sourceId],
      ),
    );
  }
  async saveDocument(document: Document): Promise<{
    documentId: string;
    change: ChangeCount;
  }> {
    const existing = await findIdentity(this.db, document);
    const id = existing?.id ?? document.id;
    if (
      existing &&
      document.content.discoveryOnly &&
      !existing.content.discoveryOnly
    ) {
      // Link validated identity aliases only, never attach a metadata lead as evidence provenance.
      await linkIdentities(this.db, { ...document, id });
      return { documentId: id, change: "unchanged" };
    }
    if (
      existing &&
      (existing.contentHash === document.contentHash ||
        document.content.discoveryOnly)
    ) {
      await this.linkSource(id, document.sourceId);
      await linkIdentities(this.db, { ...document, id });
      return { documentId: id, change: "unchanged" };
    }
    const next = {
      ...document,
      id,
      version: existing ? existing.version + 1 : 1,
      discoveredAt: existing?.discoveredAt ?? document.discoveredAt,
    };
    if (existing)
      await this.db.execute(
        "UPDATE knowledge_documents SET version=$1,content_hash=$2,definition=$3 WHERE id=$4",
        [next.version, next.contentHash, JSON.stringify(next), id],
      );
    else
      await this.db.execute(
        "INSERT INTO knowledge_documents(id,scope,canonical_url,version,content_hash,discovered_at,definition) VALUES($1,$2,$3,$4,$5,$6,$7)",
        [
          id,
          next.scope,
          next.content.canonicalUrl,
          next.version,
          next.contentHash,
          next.discoveredAt,
          JSON.stringify(next),
        ],
      );
    await this.db.execute(
      "INSERT INTO knowledge_document_versions(document_id,version,definition) VALUES($1,$2,$3)",
      [id, next.version, JSON.stringify(next)],
    );
    await this.linkSource(id, document.sourceId);
    await linkIdentities(this.db, next);
    return { documentId: id, change: existing ? "revised" : "inserted" };
  }
  private async linkSource(id: string, sourceId: string): Promise<void> {
    await this.db.execute(
      "INSERT INTO knowledge_document_sources(document_id,source_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
      [id, sourceId],
    );
  }
  async claimDiscoveryRun(run: DiscoveryRun) {
    await orchestration.claimDiscoveryRun(this.db, run);
  }
  async finishDiscoveryRun(run: DiscoveryRun) {
    await orchestration.finishDiscoveryRun(this.db, run);
  }
  async discoveryRuns(userId: string) {
    return orchestration.discoveryRuns(this.db, userId);
  }
  async saveOpportunityFeedback(item: OpportunityFeedback) {
    await orchestration.saveOpportunityFeedback(this.db, item);
  }
  async opportunityFeedback(userId: string) {
    return orchestration.opportunityFeedback(this.db, userId);
  }
  async opportunities(userId: string) {
    return opportunities.opportunities(this.db, userId);
  }
  async findOpportunity(userId: string, id: string) {
    return opportunities.findOpportunity(this.db, userId, id);
  }
  async saveOpportunity(item: KnowledgeOpportunity) {
    await opportunities.saveOpportunity(this.db, item);
  }
  async hypotheses(userId: string) {
    return exploration.hypotheses(this.db, userId);
  }
  async findHypothesis(userId: string, id: string) {
    return exploration.findHypothesis(this.db, userId, id);
  }
  async saveHypothesis(item: ExplorationHypothesis) {
    await exploration.saveHypothesis(this.db, item);
  }
  async updateHypothesis(item: ExplorationHypothesis) {
    await exploration.updateHypothesis(this.db, item);
  }
  async sourceNames(userId: string, documentId: string) {
    return exploration.sourceNames(this.db, userId, documentId);
  }
  async objectivePlans(userId: string, intentIds: readonly string[]) {
    return objectives.objectivePlans(this.db, userId, intentIds);
  }
  async objectivePlanByVersion(userId: string, planVersion: string) {
    return objectives.objectivePlanByVersion(this.db, userId, planVersion);
  }
  async saveObjectivePlan(
    userId: string,
    learningPlanId: string,
    plan: ObjectivePlan,
  ) {
    return objectives.saveObjectivePlan(this.db, userId, learningPlanId, plan);
  }
  async saveLearningPlan(plan: LearningPlan) {
    return learning.saveLearningPlan(this.db, plan);
  }
  async learningPlans(userId: string) {
    return learning.learningPlans(this.db, userId);
  }
  async findLearningPlan(userId: string, id: string) {
    return learning.findLearningPlan(this.db, userId, id);
  }
  async prerequisites(userId: string) {
    return learning.prerequisites(this.db, userId);
  }
  async savePrerequisite(edge: Prerequisite) {
    await learning.savePrerequisite(this.db, edge);
  }
  async candidates(userId: string) {
    return intelligence.candidates(this.db, userId);
  }
  async saveCandidate(candidate: SourceCandidate) {
    await intelligence.saveCandidate(this.db, candidate);
  }
  async updateCandidate(candidate: SourceCandidate) {
    await intelligence.updateCandidate(this.db, candidate);
  }
  async sourceDocuments(userId: string, sourceId: string, limit: number) {
    return intelligence.sourceDocuments(this.db, userId, sourceId, limit);
  }
  async saveSourceEvaluation(userId: string, evaluation: SourceEvaluation) {
    await intelligence.saveSourceEvaluation(this.db, userId, evaluation);
  }
  async sourceEvaluations(userId: string) {
    return intelligence.sourceEvaluations(this.db, userId);
  }
  async setMonitoring(
    userId: string,
    sourceId: string,
    status: MonitoringDecision["status"],
  ) {
    await intelligence.setMonitoring(this.db, userId, sourceId, status);
  }
  async saveEmbedding(
    userId: string,
    documentId: string,
    documentVersion: number,
    embedding: EmbeddingVector,
  ) {
    return new DocumentEmbeddings(this.db).save(
      userId,
      documentId,
      documentVersion,
      embedding.model,
      embedding.values,
    );
  }
  async semanticSearch(
    userId: string,
    embedding: EmbeddingVector,
    limit: number,
    evidenceOnly = false,
  ) {
    return new DocumentEmbeddings(this.db).nearest(
      userId,
      embedding.model,
      embedding.values,
      limit,
      evidenceOnly,
    );
  }
  async fullText(
    userId: string,
    expression: string,
    limit: number,
    evidenceOnly = false,
  ) {
    return fullText(this.db, userId, expression, limit, evidenceOnly);
  }
  async provenance(userId: string, documentId: string) {
    return provenance(this.db, userId, documentId);
  }
  async relatedDocuments(userId: string, document: Document) {
    return relatedDocuments(this.db, userId, document);
  }
  async documents(
    userId: string,
    limit: number,
    evidenceOnly = false,
  ): Promise<Document[]> {
    return decodeDocuments.parse(
      await this.db.rows(
        `SELECT d.definition FROM knowledge_documents d WHERE d.scope IN ('public',$1) ${evidenceOnly ? "AND " + evidencePrefilter : ""} ORDER BY d.discovered_at DESC,d.id LIMIT $2`,
        [userScope(userId), limit],
      ),
    );
  }
  async documentVersions(userId: string, id: string): Promise<Document[]> {
    return decodeDocuments.parse(
      await this.db.rows(
        "SELECT v.definition FROM knowledge_document_versions v JOIN knowledge_documents d ON d.id=v.document_id WHERE d.id=$1 AND d.scope IN ('public',$2) ORDER BY v.version",
        [id, userScope(userId)],
      ),
    );
  }
}
