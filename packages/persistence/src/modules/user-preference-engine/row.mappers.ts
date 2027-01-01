import type {
  AssessmentQuestion,
  Evidence,
  LearnerProfile,
  Topic,
} from "@baymax/contracts/user-preference-engine";
import type {
  EvidenceFingerprint,
  StoredEvent,
} from "@baymax/user-preference-engine/ports";
import type {
  EvidenceRow,
  FingerprintRow,
  HistoryRow,
  ProfileRow,
  TopicRow,
  QuestionRow,
} from "./row.validators.ts";

export const toProfile = (row: ProfileRow): LearnerProfile => row.snapshot;
export const toTopic = (row: TopicRow): Topic => row.definition;
export const toQuestion = (row: QuestionRow): AssessmentQuestion =>
  row.definition;

export function toEvidence(row: EvidenceRow): Evidence {
  return {
    id: row.id,
    userId: row.user_id,
    actor: row.actor,
    event: row.event,
    recordedAt: row.recorded_at,
    outcome: row.outcome,
    profileVersion: row.profile_version,
  };
}
export function toFingerprint(row: FingerprintRow): EvidenceFingerprint {
  return {
    fingerprint: row.fingerprint,
    outcome: row.outcome,
    profileVersion: row.profile_version,
  };
}
export function toHistory(row: HistoryRow): StoredEvent {
  return { event: row.event, recordedAt: row.recorded_at };
}
