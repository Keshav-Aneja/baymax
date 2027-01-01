import { Context } from "effect";
import type {
  SessionEvent,
  SessionSnapshot,
  StoredMaterial,
} from "@baymax/contracts/learning-sessions";
export interface LearningSessionRepository {
  transaction<A>(
    work: (tx: LearningSessionRepository) => Promise<A>,
  ): Promise<A>;
  findMaterial(
    ownerId: string,
    id: string,
    revision: string,
  ): Promise<StoredMaterial | undefined>;
  materialsForPlan(
    ownerId: string,
    planVersion: string,
  ): Promise<StoredMaterial[]>;
  saveMaterial(value: StoredMaterial): Promise<void>;
  findSession(
    ownerId: string,
    id: string,
  ): Promise<SessionSnapshot | undefined>;
  sessions(ownerId: string, limit: number): Promise<SessionSnapshot[]>;
  saveSession(value: SessionSnapshot): Promise<void>;
  event(ownerId: string, id: string): Promise<SessionEvent | undefined>;
  resultForAssessment(
    ownerId: string,
    eventId: string,
  ): Promise<SessionEvent | undefined>;
  events(ownerId: string, sessionId: string): Promise<SessionEvent[]>;
  recentEvents(ownerId: string, limit: number): Promise<SessionEvent[]>;
  saveEvent(value: SessionEvent): Promise<void>;
}
export class LearningSessionStore extends Context.Tag(
  "@baymax/LearningSessionStore",
)<LearningSessionStore, LearningSessionRepository>() {}
