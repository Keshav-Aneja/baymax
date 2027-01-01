import { orchestrationMigration } from "./orchestration.migration.ts";
import * as orchestration from "./orchestration.repository.ts";
import type {
  DiscoveryRun,
  OpportunityFeedback,
} from "@baymax/contracts/knowledge-opportunities";
import { opportunitiesMigration } from "./opportunities.migration.ts";
import * as opportunities from "./opportunities.repository.ts";
import type { KnowledgeOpportunity } from "@baymax/contracts/knowledge-opportunities";
import { explorationMigration } from "./exploration.migration.ts";
import * as exploration from "./exploration.repository.ts";
import type { ExplorationHypothesis } from "@baymax/contracts/knowledge-opportunities";
import { learningMigration } from "./learning.migration.ts";
import * as learning from "./learning.repository.ts";
import type {
  LearningPlan,
  Prerequisite,
} from "@baymax/contracts/knowledge-opportunities";
import { sourceIntelligenceMigration } from "./source-intelligence.migration.ts";
import * as intelligence from "./source-intelligence.repository.ts";
import type {
  SourceCandidate,
  SourceEvaluation,
  MonitoringDecision,
} from "@baymax/contracts/knowledge-opportunities";
import { discoveryMigration } from "./discovery.migration.ts";
import {
  findIdentity,
  linkIdentities,
  fullText,
  provenance,
  relatedDocuments,
} from "./discovery.repository.ts";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { Effect, Layer } from "effect";
import type {
  Document,
  IngestionRun,
  Source,
} from "@baymax/contracts/knowledge-opportunities";
import {
  KnowledgeStore,
  type KnowledgeRepository,
  type ChangeCount,
} from "@baymax/knowledge-opportunity-engine/ports";
import { OpportunityError } from "@baymax/knowledge-opportunity-engine/errors";
import { userScope } from "@baymax/knowledge-opportunity-engine/policies/sources";
import { knowledgeMigration } from "./migration.ts";
import {
  decodeSource,
  decodeSources,
  decodeDocuments,
  decodeRun,
  decodeRuns,
} from "./row-codecs.ts";

export class KnowledgeSqlite implements KnowledgeRepository {
  protected readonly db: DatabaseSync;
  constructor(path: string) {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    try {
      this.db.exec(
        "PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;",
      );
      this.db.exec(knowledgeMigration);
      this.db.exec(discoveryMigration);
      this.db.exec(sourceIntelligenceMigration);
      this.db.exec(learningMigration);
      this.db.exec(explorationMigration);
      this.db.exec(opportunitiesMigration);
      this.db.exec(orchestrationMigration);
    } catch (cause) {
      this.db.close();
      throw cause;
    }
  }
  close(): void {
    this.db.close();
  }
  transaction<A>(work: () => A extends PromiseLike<unknown> ? never : A): A {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const value = work();
      this.db.exec("COMMIT");
      return value;
    } catch (cause) {
      this.db.exec("ROLLBACK");
      throw cause;
    }
  }
  registerSource(userId: string, source: Source): Source {
    return this.transaction(() => {
      this.db
        .prepare(
          "INSERT OR IGNORE INTO knowledge_sources(id,scope,definition) VALUES(?,?,?)",
        )
        .run(source.id, source.scope, JSON.stringify(source));
      this.db
        .prepare(
          "INSERT OR IGNORE INTO knowledge_subscriptions(user_id,source_id) VALUES(?,?)",
        )
        .run(userId, source.id);
      const saved = this.findSource(userId, source.id);
      if (!saved)
        throw new OpportunityError({
          kind: "Conflict",
          message: "Source registration failed",
        });
      return saved;
    });
  }
  listSources(userId: string): Source[] {
    return decodeSources.parse(
      this.db
        .prepare(
          "SELECT json_set(s.definition,'$.status',coalesce(m.status,json_extract(s.definition,'$.status'),'active')) AS definition FROM knowledge_sources s JOIN knowledge_subscriptions sub ON s.id=sub.source_id LEFT JOIN knowledge_source_monitoring m ON m.source_id=s.id AND m.user_id=sub.user_id WHERE sub.user_id=? AND s.scope IN ('public',?) ORDER BY s.id",
        )
        .all(userId, userScope(userId)),
    );
  }
  findSource(userId: string, id: string): Source | undefined {
    const row = this.db
      .prepare(
        "SELECT json_set(s.definition,'$.status',coalesce(m.status,json_extract(s.definition,'$.status'),'active')) AS definition FROM knowledge_sources s JOIN knowledge_subscriptions sub ON s.id=sub.source_id LEFT JOIN knowledge_source_monitoring m ON m.source_id=s.id AND m.user_id=sub.user_id WHERE sub.user_id=? AND s.id=? AND s.scope IN ('public',?)",
      )
      .get(userId, id, userScope(userId));
    return row ? decodeSource.parse(row) : undefined;
  }
  updateSource(source: Source): void {
    this.db
      .prepare(
        "UPDATE knowledge_sources SET definition=? WHERE id=? AND scope=?",
      )
      .run(
        JSON.stringify({ ...source, status: "active" }),
        source.id,
        source.scope,
      );
  }
  claimRun(run: IngestionRun): void {
    this.transaction(() => {
      const running = this.db
        .prepare(
          "SELECT definition FROM knowledge_runs WHERE source_id=? AND status='running'",
        )
        .get(run.sourceId);
      if (running) {
        const old = decodeRun.parse(running);
        if (Date.parse(run.startedAt) - Date.parse(old.startedAt) < 300_000)
          throw new OpportunityError({
            kind: "Conflict",
            message: "Source synchronization already running",
          });
        this.finishRun({
          ...old,
          status: "failed",
          finishedAt: run.startedAt,
          error: "interrupted",
        });
      }
      this.db
        .prepare(
          "INSERT INTO knowledge_runs(id,source_id,user_id,status,started_at,definition) VALUES(?,?,?,?,?,?)",
        )
        .run(
          run.id,
          run.sourceId,
          run.userId,
          run.status,
          run.startedAt,
          JSON.stringify(run),
        );
    });
  }
  finishRun(run: IngestionRun): void {
    const changed = this.db
      .prepare(
        "UPDATE knowledge_runs SET status=?,definition=? WHERE id=? AND status='running'",
      )
      .run(run.status, JSON.stringify(run), run.id);
    if (Number(changed.changes) !== 1)
      throw new OpportunityError({
        kind: "Conflict",
        message: "Run is no longer active",
      });
  }
  runs(userId: string, sourceId: string): IngestionRun[] {
    return decodeRuns.parse(
      this.db
        .prepare(
          "SELECT definition FROM knowledge_runs WHERE user_id=? AND source_id=? ORDER BY started_at DESC LIMIT 100",
        )
        .all(userId, sourceId),
    );
  }
  saveDocument(document: Document): {
    documentId: string;
    change: ChangeCount;
  } {
    const existing = findIdentity(this.db, document);
    const id = existing?.id ?? document.id;
    if (existing && existing.contentHash === document.contentHash) {
      this.linkSource(id, document.sourceId);
      linkIdentities(this.db, { ...document, id });
      return { documentId: id, change: "unchanged" };
    }
    const next = {
      ...document,
      id,
      version: existing ? existing.version + 1 : 1,
      discoveredAt: existing?.discoveredAt ?? document.discoveredAt,
    };
    if (existing)
      this.db
        .prepare(
          "UPDATE knowledge_documents SET version=?,content_hash=?,definition=? WHERE id=?",
        )
        .run(next.version, next.contentHash, JSON.stringify(next), id);
    else
      this.db
        .prepare(
          "INSERT INTO knowledge_documents(id,scope,canonical_url,version,content_hash,discovered_at,definition) VALUES(?,?,?,?,?,?,?)",
        )
        .run(
          id,
          next.scope,
          next.content.canonicalUrl,
          next.version,
          next.contentHash,
          next.discoveredAt,
          JSON.stringify(next),
        );
    this.db
      .prepare(
        "INSERT INTO knowledge_document_versions(document_id,version,definition) VALUES(?,?,?)",
      )
      .run(id, next.version, JSON.stringify(next));
    this.linkSource(id, document.sourceId);
    linkIdentities(this.db, next);
    return { documentId: id, change: existing ? "revised" : "inserted" };
  }
  private linkSource(id: string, sourceId: string): void {
    this.db
      .prepare(
        "INSERT OR IGNORE INTO knowledge_document_sources(document_id,source_id) VALUES(?,?)",
      )
      .run(id, sourceId);
  }
  claimDiscoveryRun(run: DiscoveryRun) {
    orchestration.claimDiscoveryRun(this.db, run);
  }
  finishDiscoveryRun(run: DiscoveryRun) {
    orchestration.finishDiscoveryRun(this.db, run);
  }
  discoveryRuns(userId: string) {
    return orchestration.discoveryRuns(this.db, userId);
  }
  saveOpportunityFeedback(item: OpportunityFeedback) {
    orchestration.saveOpportunityFeedback(this.db, item);
  }
  opportunityFeedback(userId: string) {
    return orchestration.opportunityFeedback(this.db, userId);
  }
  opportunities(userId: string) {
    return opportunities.opportunities(this.db, userId);
  }
  findOpportunity(userId: string, id: string) {
    return opportunities.findOpportunity(this.db, userId, id);
  }
  saveOpportunity(item: KnowledgeOpportunity) {
    opportunities.saveOpportunity(this.db, item);
  }
  hypotheses(userId: string) {
    return exploration.hypotheses(this.db, userId);
  }
  findHypothesis(userId: string, id: string) {
    return exploration.findHypothesis(this.db, userId, id);
  }
  saveHypothesis(item: ExplorationHypothesis) {
    exploration.saveHypothesis(this.db, item);
  }
  updateHypothesis(item: ExplorationHypothesis) {
    exploration.updateHypothesis(this.db, item);
  }
  sourceNames(userId: string, documentId: string) {
    return exploration.sourceNames(this.db, userId, documentId);
  }
  saveLearningPlan(plan: LearningPlan) {
    return learning.saveLearningPlan(this.db, plan);
  }
  learningPlans(userId: string) {
    return learning.learningPlans(this.db, userId);
  }
  findLearningPlan(userId: string, id: string) {
    return learning.findLearningPlan(this.db, userId, id);
  }
  prerequisites(userId: string) {
    return learning.prerequisites(this.db, userId);
  }
  savePrerequisite(edge: Prerequisite) {
    learning.savePrerequisite(this.db, edge);
  }
  candidates(userId: string) {
    return intelligence.candidates(this.db, userId);
  }
  saveCandidate(candidate: SourceCandidate) {
    intelligence.saveCandidate(this.db, candidate);
  }
  updateCandidate(candidate: SourceCandidate) {
    intelligence.updateCandidate(this.db, candidate);
  }
  sourceDocuments(userId: string, sourceId: string, limit: number) {
    return intelligence.sourceDocuments(this.db, userId, sourceId, limit);
  }
  saveSourceEvaluation(userId: string, evaluation: SourceEvaluation) {
    intelligence.saveSourceEvaluation(this.db, userId, evaluation);
  }
  sourceEvaluations(userId: string) {
    return intelligence.sourceEvaluations(this.db, userId);
  }
  setMonitoring(
    userId: string,
    sourceId: string,
    status: MonitoringDecision["status"],
  ) {
    intelligence.setMonitoring(this.db, userId, sourceId, status);
  }
  fullText(userId: string, expression: string, limit: number) {
    return fullText(this.db, userId, expression, limit);
  }
  provenance(userId: string, documentId: string) {
    return provenance(this.db, userId, documentId);
  }
  relatedDocuments(userId: string, document: Document) {
    return relatedDocuments(this.db, userId, document);
  }
  documents(userId: string, limit: number): Document[] {
    return decodeDocuments.parse(
      this.db
        .prepare(
          "SELECT definition FROM knowledge_documents WHERE scope IN ('public',?) ORDER BY discovered_at DESC,id LIMIT ?",
        )
        .all(userScope(userId), limit),
    );
  }
  documentVersions(userId: string, id: string): Document[] {
    return decodeDocuments.parse(
      this.db
        .prepare(
          "SELECT v.definition FROM knowledge_document_versions v JOIN knowledge_documents d ON d.id=v.document_id WHERE d.id=? AND d.scope IN ('public',?) ORDER BY v.version",
        )
        .all(id, userScope(userId)),
    );
  }
}
export function knowledgeSqliteLayer(path: string) {
  return Layer.scoped(
    KnowledgeStore,
    Effect.acquireRelease(
      Effect.try({
        try: () => new KnowledgeSqlite(path),
        catch: (cause) =>
          new OpportunityError({
            kind: "StorageFailure",
            message: "Could not open knowledge database",
            cause,
          }),
      }),
      (store) => Effect.sync(() => store.close()),
    ),
  );
}
