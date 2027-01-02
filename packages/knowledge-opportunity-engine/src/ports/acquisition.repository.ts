import type { ExtractionArtifact } from "@baymax/contracts/knowledge-opportunities";
export interface AcquisitionRepository {
  saveExtraction(userId: string, artifact: ExtractionArtifact): Promise<void>;
  extraction(
    userId: string,
    documentId: string,
    version: number,
  ): Promise<ExtractionArtifact | undefined>;
}
