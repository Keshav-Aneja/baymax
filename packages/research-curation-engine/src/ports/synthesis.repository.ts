import type { CanonicalSynthesis } from "@baymax/contracts/research-curation";
export interface SynthesisRepository {
  synthesis(
    userId: string,
    runId: string,
  ): Promise<CanonicalSynthesis | undefined>;
  saveSynthesis(synthesis: CanonicalSynthesis): Promise<void>;
  claimSynthesisModel(userId: string, runId: string): Promise<boolean>;
}
