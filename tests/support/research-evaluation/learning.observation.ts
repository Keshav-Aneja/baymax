import type { LearningTreatment } from "@baymax/contracts/learning-engine/treatment";
import type {
  ObjectivePlan,
  SearchGroup,
} from "@baymax/contracts/knowledge-opportunities";
import type {
  ShadowVerdict,
  CriterionAction,
  LessonHandoff,
  RunDecision,
} from "@baymax/contracts/research-curation";
import type { DiscoveryMatch } from "@baymax/contracts/knowledge-opportunities";
import type { RankingDecision } from "@baymax/contracts/research-curation";
import type { DecisionBatch } from "@baymax/knowledge-opportunity-engine/decision-observer";
import type { CaseObservation } from "./benchmark.observation.ts";
import type { Arm } from "./learning.validators.ts";

export interface Trial {
  arm: Arm;
  minutes: number;
  reverse: boolean;
  requestKey: string;
  intentOnly: boolean;
  treatment?: LearningTreatment;
}
export interface LearningObservation extends CaseObservation {
  trial: Trial;
  decisionTrace: readonly DecisionBatch[];
  durableInvestigatedVersions: number;
  objectiveShadows: readonly { plan: ObjectivePlan; verdict: ShadowVerdict }[];
  unassessedRuns: number;
  searchGroups: readonly SearchGroup[];
  criterionActions: readonly CriterionAction[];
  lessonHandoffs: readonly LessonHandoff[];
  lessonDecisions: readonly RunDecision[];
  pool: DiscoveryMatch[];
  ranking: RankingDecision[];
  questionPools: Map<string, DiscoveryMatch[]>;
  durations: {
    acquisition: number;
    discovery: number;
    research: number;
    handoff: number;
  };
}
