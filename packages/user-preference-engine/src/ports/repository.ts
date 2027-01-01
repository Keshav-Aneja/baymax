import type {
  Actor,
  AssessmentQuestion,
  Evidence,
  EventResult,
  IntelligenceEvent,
  LearnerProfile,
  Topic,
  ProfileVersion,
} from "@baymax/contracts/user-preference-engine";
import { Context } from "effect";

export type { ProfileVersion };
export type StoredEvent = Pick<Evidence, "recordedAt" | "event">;
export type EventOf<K extends IntelligenceEvent["type"]> = Extract<
  IntelligenceEvent,
  { type: K }
>;
export type EvidenceFingerprint = Pick<
  EventResult,
  "outcome" | "profileVersion"
> & { fingerprint: string };

export interface TopicRegistry {
  topics(): Promise<Topic[]>;
  resolve(name: string): Promise<Topic | undefined>;
  findTopic(id: string): Promise<Topic | undefined>;
  insertTopic(topic: Topic): Promise<Topic>;
}

export interface ProfileRepository {
  profile(
    userId: string,
    at: string,
    version?: number,
  ): Promise<LearnerProfile>;
  versions(userId: string, at: string): Promise<ProfileVersion[]>;
  saveSnapshot(profile: LearnerProfile, eventId: string): Promise<void>;
}
export interface AssessmentRepository {
  addQuestion(
    userId: string,
    question: AssessmentQuestion,
  ): Promise<AssessmentQuestion>;
  question(userId: string, id: string): Promise<AssessmentQuestion>;
  questions(userId: string): Promise<AssessmentQuestion[]>;
}
export interface EvidenceRepository {
  evidence(userId: string, limit: number): Promise<Evidence[]>;
  findEvidenceBatch(userId: string, ids: string[]): Promise<Evidence[]>;
  findEvidence(userId: string, id: string): Promise<Evidence | undefined>;
  fingerprint(
    userId: string,
    id: string,
  ): Promise<EvidenceFingerprint | undefined>;
  history(
    userId: string,
    type: IntelligenceEvent["type"],
    since?: string,
  ): Promise<StoredEvent[]>;
  appendEvidence(input: {
    userId: string;
    actor: Actor;
    event: IntelligenceEvent;
    fingerprint: string;
    recordedAt: string;
    outcome: EventResult["outcome"];
    profileVersion: number;
  }): Promise<void>;
}

export interface IntelligenceRepository
  extends
    TopicRegistry,
    ProfileRepository,
    AssessmentRepository,
    EvidenceRepository {
  // The transaction callback receives a connection-bound repository; no provider calls inside.
  transaction<A>(
    work: (repository: IntelligenceRepository) => Promise<A>,
  ): Promise<A>;
}

export class Repository extends Context.Tag(
  "@baymax/user-preference-engine/Repository",
)<Repository, IntelligenceRepository>() {}
