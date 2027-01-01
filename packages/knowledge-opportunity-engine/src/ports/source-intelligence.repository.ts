import type {
  Document,
  SourceCandidate,
  SourceEvaluation,
  MonitoringDecision,
} from "@baymax/contracts/knowledge-opportunities";
export interface SourceIntelligenceRepository {
  candidates(userId: string): Promise<SourceCandidate[]>;
  saveCandidate(candidate: SourceCandidate): Promise<void>;
  updateCandidate(candidate: SourceCandidate): Promise<void>;
  sourceDocuments(
    userId: string,
    sourceId: string,
    limit: number,
  ): Promise<Document[]>;
  saveSourceEvaluation(
    userId: string,
    evaluation: SourceEvaluation,
  ): Promise<void>;
  sourceEvaluations(userId: string): Promise<SourceEvaluation[]>;
  setMonitoring(
    userId: string,
    sourceId: string,
    status: MonitoringDecision["status"],
  ): Promise<void>;
}
