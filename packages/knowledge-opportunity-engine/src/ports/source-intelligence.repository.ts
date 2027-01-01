import type {
  Document,
  SourceCandidate,
  SourceEvaluation,
  MonitoringDecision,
} from "@baymax/contracts/knowledge-opportunities";
export interface SourceIntelligenceRepository {
  candidates(userId: string): SourceCandidate[];
  saveCandidate(candidate: SourceCandidate): void;
  updateCandidate(candidate: SourceCandidate): void;
  sourceDocuments(userId: string, sourceId: string, limit: number): Document[];
  saveSourceEvaluation(userId: string, evaluation: SourceEvaluation): void;
  sourceEvaluations(userId: string): SourceEvaluation[];
  setMonitoring(
    userId: string,
    sourceId: string,
    status: MonitoringDecision["status"],
  ): void;
}
