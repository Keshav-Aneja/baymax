import type {
  EmergingObservation,
  EmergingOrigin,
} from "@baymax/contracts/knowledge-opportunities";
import type { SignalRecord } from "../modules/emerging/lineage.policy.ts";
export interface EmergingRepository {
  saveEmergingObservation(
    userId: string,
    observation: EmergingObservation,
  ): Promise<void>;
  emergingObservations(
    userId: string,
    limit: number,
  ): Promise<EmergingObservation[]>;
  emergingSignals(userId: string, limit: number): Promise<SignalRecord[]>;
  emergingOrigins(
    userId: string,
    canonicalUrls: readonly string[],
  ): Promise<Map<string, EmergingOrigin[]>>;
}
