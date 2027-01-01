import type {
  QuestionResult,
  InvestigatedVersion,
  ResearchBrief,
} from "@baymax/contracts/research-curation";
export interface InvestigationRepository {
  brief(userId: string, runId: string): Promise<ResearchBrief | undefined>;
  saveBrief(brief: ResearchBrief): Promise<void>;
  questionResults(userId: string, runId: string): Promise<QuestionResult[]>;
  saveQuestionResult(item: QuestionResult): Promise<void>;
  investigatedVersions(
    userId: string,
    runId: string,
  ): Promise<InvestigatedVersion[]>;
  recordInvestigatedVersion(
    userId: string,
    runId: string,
    version: InvestigatedVersion,
  ): Promise<boolean>;
  claimLease(
    userId: string,
    runId: string,
    leaseId: string,
    now: string,
    expiresAt: string,
  ): Promise<boolean>;
  ownsLease(
    userId: string,
    runId: string,
    leaseId: string,
    now: string,
  ): Promise<boolean>;
  releaseLease(userId: string, runId: string, leaseId: string): Promise<void>;
}
