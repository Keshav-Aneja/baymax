import type {
  PairVerification,
  VerificationMode,
  VerificationReport,
} from "@baymax/contracts/research-curation";
export interface VerificationRepository {
  verificationReport(
    userId: string,
    runId: string,
    mode?: VerificationMode,
  ): Promise<VerificationReport | undefined>;
  claimVerification(report: VerificationReport): Promise<boolean>;
  saveVerification(report: VerificationReport): Promise<void>;
  verificationPairs(
    userId: string,
    fingerprints: readonly string[],
  ): Promise<PairVerification[]>;
  saveVerificationPairs(
    userId: string,
    pairs: readonly PairVerification[],
  ): Promise<void>;
}
