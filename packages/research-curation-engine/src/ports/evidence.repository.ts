import type { EvidenceBundle } from "@baymax/contracts/research-curation";
export interface EvidenceRepository {
  evidenceBundle(
    userId: string,
    runId: string,
  ): Promise<EvidenceBundle | undefined>;
  saveEvidenceBundle(bundle: EvidenceBundle): Promise<void>;
}
