import { Context, type Effect } from "effect";
import type {
  ApprovedExerciseBinding,
  FreeResponseAttempt,
  ResponseFeedbackProposal,
} from "@baymax/contracts/learning-sessions/free-response";
import type { LearningSessionError } from "../../shared/errors.ts";

export class FreeResponseAuthority extends Context.Tag(
  "@baymax/FreeResponseAuthority",
)<
  FreeResponseAuthority,
  {
    approvedExercise(
      ownerId: string,
      curriculumId: string,
      lessonRevision: string,
      unitId?: string,
    ): Effect.Effect<ApprovedExerciseBinding | undefined, LearningSessionError>;
  }
>() {}

export class FreeResponseAdvisor extends Context.Tag(
  "@baymax/FreeResponseAdvisor",
)<
  FreeResponseAdvisor,
  {
    advise(
      binding: ApprovedExerciseBinding,
      answer: string,
    ): Effect.Effect<ResponseFeedbackProposal, LearningSessionError>;
  }
>() {}

export interface FreeResponseRepository {
  read(
    ownerId: string,
    attemptId: string,
  ): Promise<FreeResponseAttempt | undefined>;
  submit(
    record: Extract<FreeResponseAttempt, { status: "submitted" }>,
  ): Promise<FreeResponseAttempt>;
  claim(
    ownerId: string,
    attemptId: string,
    requestId: string,
    at: string,
  ): Promise<{ record: FreeResponseAttempt; claimed: boolean }>;
  settle(
    record: Extract<
      FreeResponseAttempt,
      { status: "advice-ready" | "advice-blocked" }
    >,
  ): Promise<FreeResponseAttempt>;
  /** Atomically save reviewed evidence and transition the private attempt. */
  review(
    record: Extract<FreeResponseAttempt, { status: "reviewed" }>,
  ): Promise<FreeResponseAttempt>;
}
export class FreeResponseStore extends Context.Tag("@baymax/FreeResponseStore")<
  FreeResponseStore,
  FreeResponseRepository
>() {}
