import * as verification from "./verification.repository.ts";
import type {
  VerificationReport,
  VerificationMode,
  PairVerification,
} from "@baymax/contracts/research-curation";
import * as criterion from "./criterion-gaps.repository.ts";
import type { CriterionAction } from "@baymax/contracts/research-curation";
import * as objective from "./objective-binding.repository.ts";
import type {
  EmbeddingVector,
  ObjectivePlan,
  SearchGroup,
} from "@baymax/contracts/knowledge-opportunities";
import * as investigated from "./investigated-versions.repository.ts";
import type { InvestigatedVersion } from "@baymax/contracts/research-curation";
import * as cycleStorage from "./orchestration.repository.ts";
import type {
  ResearchCycle,
  RecordedResearchFeedback,
} from "@baymax/contracts/research-curation";
import * as memoryStorage from "./memory.repository.ts";
import type {
  ResearchMemoryEntry,
  PackageFreshness,
} from "@baymax/contracts/research-curation";
import * as lessonStorage from "./lesson.repository.ts";
import type { RunDecision } from "@baymax/contracts/research-curation";
import * as curationStorage from "./curation.repository.ts";
import type { KnowledgePackage } from "@baymax/contracts/research-curation";
import * as gapStorage from "./gaps.repository.ts";
import type {
  ResearchGap,
  GapReport,
} from "@baymax/contracts/research-curation";
import * as synthesis from "./synthesis.repository.ts";
import type { CanonicalSynthesis } from "@baymax/contracts/research-curation";
import * as evidence from "./evidence.repository.ts";
import type { EvidenceBundle } from "@baymax/contracts/research-curation";
import * as investigation from "./investigation.repository.ts";
import type {
  ResearchBrief,
  QuestionResult,
} from "@baymax/contracts/research-curation";
import type {
  RankingBatch,
  RankingResult,
  ResearchRun,
  ResearchStatus,
} from "@baymax/contracts/research-curation";
import type { ResearchRepository } from "@baymax/research-curation-engine/ports";
import type {
  PgSession,
  PostgresDatabase,
} from "../../postgres/database.service.ts";
import {
  batchRow,
  decisionRow,
  runRow,
  opportunityIdRow,
} from "./ranking.validators.ts";
import { toBatch, toRun } from "./ranking.mappers.ts";

export class PostgresResearchRepository implements ResearchRepository {
  constructor(
    private readonly db: PgSession,
    private readonly database: PostgresDatabase,
  ) {}
  async transaction<A>(
    work: (repository: ResearchRepository) => Promise<A>,
  ): Promise<A> {
    return this.database.transaction(async (tx) => {
      await tx.execute("SELECT pg_advisory_xact_lock(642818733)");
      return work(new PostgresResearchRepository(tx, this.database));
    });
  }
  private async decisions(userId: string, batchId: string) {
    return decisionRow
      .array()
      .parse(
        await this.db.rows(
          "SELECT definition FROM research_ranking_decisions WHERE user_id=$1 AND batch_id=$2 ORDER BY ordinal",
          [userId, batchId],
        ),
      );
  }
  async findBatch(
    userId: string,
    id: string,
  ): Promise<RankingResult | undefined> {
    const row = await this.db.row(
      "SELECT definition FROM research_ranking_batches WHERE user_id=$1 AND id=$2",
      [userId, id],
    );
    if (!row) return undefined;
    const batch = toBatch(
      batchRow.parse(row),
      await this.decisions(userId, id),
    );
    const runs = runRow
      .array()
      .parse(
        await this.db.rows(
          "SELECT r.definition FROM research_runs r JOIN research_ranking_decisions d ON d.user_id=r.user_id AND d.batch_id=r.batch_id AND d.opportunity_id=r.opportunity_id WHERE r.user_id=$1 AND r.batch_id=$2 ORDER BY d.ordinal",
          [userId, id],
        ),
      )
      .map(toRun);
    return { batch, runs };
  }
  async batches(userId: string) {
    const rows = batchRow
      .array()
      .parse(
        await this.db.rows(
          "SELECT definition FROM research_ranking_batches WHERE user_id=$1 ORDER BY ranked_at DESC,id LIMIT 100",
          [userId],
        ),
      );
    const batches: RankingBatch[] = [];
    for (const row of rows)
      batches.push(
        toBatch(row, await this.decisions(userId, row.definition.id)),
      );
    return batches;
  }
  async runs(userId: string) {
    return runRow
      .array()
      .parse(
        await this.db.rows(
          "SELECT definition FROM research_runs WHERE user_id=$1 ORDER BY updated_at DESC,id LIMIT 100",
          [userId],
        ),
      )
      .map(toRun);
  }
  async activeOpportunityIds(userId: string) {
    return opportunityIdRow
      .array()
      .parse(
        await this.db.rows(
          "SELECT opportunity_id FROM research_runs WHERE user_id=$1 AND status IN ('pending','planning','retrieving','analyzing','verifying','synthesizing','checking_gaps','curating','validating')",
          [userId],
        ),
      )
      .map((row) => row.opportunity_id);
  }
  async findRun(userId: string, id: string) {
    const row = await this.db.row(
      "SELECT definition FROM research_runs WHERE user_id=$1 AND id=$2",
      [userId, id],
    );
    return row ? toRun(runRow.parse(row)) : undefined;
  }
  bindRunObjective(userId: string, runId: string, plan: ObjectivePlan) {
    return objective.bindRunObjective(this.db, userId, runId, plan);
  }
  runObjective(userId: string, runId: string) {
    return objective.runObjective(this.db, userId, runId);
  }
  searchGroups(userId: string, runId: string) {
    return criterion.searchGroups(this.db, userId, runId);
  }
  saveSearchGroups(
    userId: string,
    runId: string,
    groups: readonly SearchGroup[],
  ) {
    return criterion.saveSearchGroups(this.db, userId, runId, groups);
  }
  criterionActions(userId: string, runId: string) {
    return criterion.criterionActions(this.db, userId, runId);
  }
  saveCriterionAction(userId: string, runId: string, action: CriterionAction) {
    return criterion.saveCriterionAction(this.db, userId, runId, action);
  }

  async saveBatch(batch: RankingBatch, runs: ResearchRun[]) {
    const { decisions, ...metadata } = batch;
    await this.db.execute(
      "INSERT INTO research_ranking_batches(user_id,id,profile_version,ranked_at,definition) VALUES($1,$2,$3,$4,$5)",
      [
        batch.userId,
        batch.id,
        batch.profileVersion,
        batch.rankedAt,
        JSON.stringify(metadata),
      ],
    );
    for (const [ordinal, decision] of decisions.entries())
      await this.db.execute(
        "INSERT INTO research_ranking_decisions(user_id,batch_id,opportunity_id,ordinal,definition) VALUES($1,$2,$3,$4,$5)",
        [
          batch.userId,
          batch.id,
          decision.opportunityId,
          ordinal,
          JSON.stringify(decision),
        ],
      );
    for (const run of runs)
      await this.db.execute(
        "INSERT INTO research_runs(user_id,id,batch_id,opportunity_id,status,updated_at,definition) VALUES($1,$2,$3,$4,$5,$6,$7)",
        [
          run.userId,
          run.id,
          run.rankingBatchId,
          run.opportunity.id,
          run.status,
          run.updatedAt,
          JSON.stringify(run),
        ],
      );
  }
  async updateRun(run: ResearchRun, expected: ResearchStatus) {
    return (
      (await this.db.execute(
        "UPDATE research_runs SET status=$1,updated_at=$2,definition=$3 WHERE user_id=$4 AND id=$5 AND status=$6",
        [
          run.status,
          run.updatedAt,
          JSON.stringify(run),
          run.userId,
          run.id,
          expected,
        ],
      )) === 1
    );
  }
  brief(userId: string, runId: string) {
    return investigation.brief(this.db, userId, runId);
  }
  saveBrief(brief: ResearchBrief) {
    return investigation.saveBrief(this.db, brief);
  }
  questionResults(userId: string, runId: string) {
    return investigation.questionResults(this.db, userId, runId);
  }
  investigatedVersions(userId: string, runId: string) {
    return investigated.investigatedVersions(this.db, userId, runId);
  }
  recordInvestigatedVersion(
    userId: string,
    runId: string,
    version: InvestigatedVersion,
  ) {
    return investigated.recordInvestigatedVersion(
      this.db,
      userId,
      runId,
      version,
    );
  }
  saveQuestionResult(result: QuestionResult) {
    return investigation.saveQuestionResult(this.db, result);
  }
  claimLease(
    userId: string,
    runId: string,
    leaseId: string,
    at: string,
    expiresAt: string,
  ) {
    return investigation.claimLease(
      this.db,
      userId,
      runId,
      leaseId,
      at,
      expiresAt,
    );
  }
  ownsLease(userId: string, runId: string, leaseId: string, at: string) {
    return investigation.ownsLease(this.db, userId, runId, leaseId, at);
  }
  releaseLease(userId: string, runId: string, leaseId: string) {
    return investigation.releaseLease(this.db, userId, runId, leaseId);
  }
  evidenceBundle(userId: string, runId: string) {
    return evidence.evidenceBundle(this.db, userId, runId);
  }
  saveEvidenceBundle(bundle: EvidenceBundle) {
    return evidence.saveEvidenceBundle(this.db, bundle);
  }
  synthesis(userId: string, runId: string) {
    return synthesis.synthesis(this.db, userId, runId);
  }
  saveSynthesis(artifact: CanonicalSynthesis) {
    return synthesis.saveSynthesis(this.db, artifact);
  }
  claimSynthesisModel(userId: string, runId: string) {
    return synthesis.claimSynthesisModel(this.db, userId, runId);
  }
  gaps(userId: string, runId: string) {
    return gapStorage.gaps(this.db, userId, runId);
  }
  saveGap(gap: ResearchGap) {
    return gapStorage.saveGap(this.db, gap);
  }
  gapReport(userId: string, runId: string) {
    return gapStorage.gapReport(this.db, userId, runId);
  }
  saveGapReport(report: GapReport) {
    return gapStorage.saveGapReport(this.db, report);
  }
  knowledgePackage(userId: string, runId: string) {
    return curationStorage.knowledgePackage(this.db, userId, runId);
  }
  saveKnowledgePackage(value: KnowledgePackage) {
    return curationStorage.saveKnowledgePackage(this.db, value);
  }
  lessonDecisions(userId: string, runId: string) {
    return lessonStorage.lessonDecisions(this.db, userId, runId);
  }
  saveLessonDecisions(
    value: KnowledgePackage,
    decisions: readonly RunDecision[],
  ) {
    return lessonStorage.saveLessonDecisions(this.db, value, decisions);
  }

  verificationReport(userId: string, runId: string, mode?: VerificationMode) {
    return verification.verificationReport(this.db, userId, runId, mode);
  }
  claimVerification(report: VerificationReport) {
    return verification.claimVerification(this.db, report);
  }
  saveVerification(report: VerificationReport) {
    return verification.saveVerification(this.db, report);
  }
  verificationPairs(userId: string, keys: readonly string[]) {
    return verification.verificationPairs(this.db, userId, keys);
  }
  saveVerificationPairs(userId: string, pairs: readonly PairVerification[]) {
    return verification.saveVerificationPairs(this.db, userId, pairs);
  }
  memoryEntries(
    userId: string,
    query: string,
    limit: number,
    embedding?: EmbeddingVector,
  ) {
    return memoryStorage.memoryEntries(
      this.db,
      userId,
      query,
      limit,
      embedding,
    );
  }
  saveMemoryEntry(value: ResearchMemoryEntry) {
    return memoryStorage.saveMemoryEntry(this.db, value);
  }
  updateMemoryEntry(
    value: ResearchMemoryEntry,
    expected: ResearchMemoryEntry["status"],
  ) {
    return memoryStorage.updateMemoryEntry(this.db, value, expected);
  }
  savePackageFreshness(userId: string, value: PackageFreshness) {
    return memoryStorage.savePackageFreshness(this.db, userId, value);
  }
  packageFreshness(userId: string, packageId: string) {
    return memoryStorage.packageFreshness(this.db, userId, packageId);
  }
  cycle(userId: string, id: string) {
    return cycleStorage.cycle(this.db, userId, id);
  }
  cycles(userId: string) {
    return cycleStorage.cycles(this.db, userId);
  }
  saveCycle(value: ResearchCycle) {
    return cycleStorage.saveCycle(this.db, value);
  }
  claimCycleLease(
    userId: string,
    cycleId: string,
    leaseId: string,
    at: string,
    expiresAt: string,
  ) {
    return cycleStorage.claimCycleLease(
      this.db,
      userId,
      cycleId,
      leaseId,
      at,
      expiresAt,
    );
  }
  ownsCycleLease(userId: string, cycleId: string, leaseId: string, at: string) {
    return cycleStorage.ownsCycleLease(this.db, userId, cycleId, leaseId, at);
  }
  releaseCycleLease(userId: string, cycleId: string, leaseId: string) {
    return cycleStorage.releaseCycleLease(this.db, userId, cycleId, leaseId);
  }
  feedback(userId: string) {
    return cycleStorage.feedback(this.db, userId);
  }
  saveFeedback(value: RecordedResearchFeedback) {
    return cycleStorage.saveFeedback(this.db, value);
  }
}
