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
}
export interface LearningObservation extends CaseObservation {
  trial: Trial;
  decisionTrace: readonly DecisionBatch[];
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
