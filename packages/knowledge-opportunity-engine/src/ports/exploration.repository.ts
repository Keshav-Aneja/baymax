import type { ExplorationHypothesis } from "@baymax/contracts/knowledge-opportunities";
export interface ExplorationRepository {
  hypotheses(userId: string): ExplorationHypothesis[];
  findHypothesis(userId: string, id: string): ExplorationHypothesis | undefined;
  saveHypothesis(hypothesis: ExplorationHypothesis): void;
  updateHypothesis(hypothesis: ExplorationHypothesis): void;
  sourceNames(userId: string, documentId: string): string[];
}
