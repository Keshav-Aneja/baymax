import type { ExplorationHypothesis } from "@baymax/contracts/knowledge-opportunities";
export interface ExplorationRepository {
  hypotheses(userId: string): Promise<ExplorationHypothesis[]>;
  findHypothesis(
    userId: string,
    id: string,
  ): Promise<ExplorationHypothesis | undefined>;
  saveHypothesis(hypothesis: ExplorationHypothesis): Promise<void>;
  updateHypothesis(hypothesis: ExplorationHypothesis): Promise<void>;
  sourceNames(userId: string, documentId: string): Promise<string[]>;
}
