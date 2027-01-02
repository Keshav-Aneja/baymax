import type { VerificationRepository } from "./verification.repository.ts";
import type {
  ObjectivePlan,
  SearchGroup,
} from "@baymax/contracts/knowledge-opportunities";
import type { OrchestrationRepository } from "./orchestration.repository.ts";
import type { MemoryRepository } from "./memory.repository.ts";
import type { CurationRepository } from "./curation.repository.ts";
import type { GapsRepository } from "./gaps.repository.ts";
import type { SynthesisRepository } from "./synthesis.repository.ts";
import type { EvidenceRepository } from "./evidence.repository.ts";
import type { InvestigationRepository } from "./investigation.repository.ts";
import { Context } from "effect";
import type {
  CriterionAction,
  RankingBatch,
  RankingResult,
  ResearchRun,
  ResearchStatus,
} from "@baymax/contracts/research-curation";
export interface ResearchRepository
  extends
    InvestigationRepository,
    EvidenceRepository,
    SynthesisRepository,
    GapsRepository,
    CurationRepository,
    MemoryRepository,
    VerificationRepository,
    OrchestrationRepository {
  transaction<A>(
    work: (repository: ResearchRepository) => Promise<A>,
  ): Promise<A>;
  findBatch(userId: string, id: string): Promise<RankingResult | undefined>;
  batches(userId: string): Promise<RankingBatch[]>;
  runs(userId: string): Promise<ResearchRun[]>;
  activeOpportunityIds(userId: string): Promise<string[]>;
  findRun(userId: string, id: string): Promise<ResearchRun | undefined>;
  saveBatch(batch: RankingBatch, runs: ResearchRun[]): Promise<void>;
  bindRunObjective(
    userId: string,
    runId: string,
    plan: ObjectivePlan,
  ): Promise<void>;
  runObjective(
    userId: string,
    runId: string,
  ): Promise<ObjectivePlan | undefined>;
  searchGroups(userId: string, runId: string): Promise<SearchGroup[]>;
  saveSearchGroups(
    userId: string,
    runId: string,
    groups: readonly SearchGroup[],
  ): Promise<void>;
  criterionActions(userId: string, runId: string): Promise<CriterionAction[]>;
  saveCriterionAction(
    userId: string,
    runId: string,
    action: CriterionAction,
  ): Promise<void>;
  updateRun(run: ResearchRun, expected: ResearchStatus): Promise<boolean>;
}
export class ResearchStore extends Context.Tag("@baymax/ResearchStore")<
  ResearchStore,
  ResearchRepository
>() {}
