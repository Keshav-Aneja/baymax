import type {
  Actor,
  AssessmentQuestion,
  Evidence,
  EventResult,
  IntelligenceEvent,
  LearnerProfile,
  Topic,
} from "@baymax/contracts/user-preference-engine";
import { Context } from "effect";

export type ProfileVersion = { version: number; eventId: string | null };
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
  topics(): Topic[];
  resolve(name: string): Topic | undefined;
  findTopic(id: string): Topic | undefined;
  insertTopic(topic: Topic): Topic;
}

export interface ProfileRepository {
  profile(userId: string, at: string, version?: number): LearnerProfile;
  versions(userId: string, at: string): ProfileVersion[];
  saveSnapshot(profile: LearnerProfile, eventId: string): void;
}
export interface AssessmentRepository {
  addQuestion(userId: string, question: AssessmentQuestion): AssessmentQuestion;
  question(userId: string, id: string): AssessmentQuestion;
  questions(userId: string): AssessmentQuestion[];
}
export interface EvidenceRepository {
  evidence(userId: string, limit: number): Evidence[];
  findEvidence(userId: string, id: string): Evidence | undefined;
  fingerprint(userId: string, id: string): EvidenceFingerprint | undefined;
  history(
    userId: string,
    type: IntelligenceEvent["type"],
    since?: string,
  ): StoredEvent[];
  appendEvidence(input: {
    userId: string;
    actor: Actor;
    event: IntelligenceEvent;
    fingerprint: string;
    recordedAt: string;
    outcome: EventResult["outcome"];
    profileVersion: number;
  }): void;
}

export interface IntelligenceRepository
  extends
    TopicRegistry,
    ProfileRepository,
    AssessmentRepository,
    EvidenceRepository {
  // The transaction callback is synchronous and must never suspend.
  transaction<A>(work: () => A extends PromiseLike<unknown> ? never : A): A;
}

export class Repository extends Context.Tag(
  "@baymax/user-preference-engine/Repository",
)<Repository, IntelligenceRepository>() {}
