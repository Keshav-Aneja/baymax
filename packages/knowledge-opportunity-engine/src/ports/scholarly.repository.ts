import type {
  PaperIdentity,
  PublicationWarning,
  ScholarlyObservation,
} from "@baymax/contracts/knowledge-opportunities";
export interface ScholarlyRepository {
  saveScholarlyObservation(
    userId: string,
    observation: ScholarlyObservation,
  ): Promise<void>;
  scholarlyObservations(
    userId: string,
    limit: number,
  ): Promise<ScholarlyObservation[]>;
  publicationWarnings(identity: PaperIdentity): Promise<PublicationWarning[]>;
}
