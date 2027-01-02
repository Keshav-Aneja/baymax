import type {
  ProgressionApplyReceipt,
  ProgressionDecision,
  ProgressionInput,
  ProgressionSelection,
  ReviewedCurriculumAttempt,
} from "@baymax/contracts/learning-sessions/progression";
import { Context, type Effect } from "effect";
import type { LearningSessionError } from "../../shared/errors.ts";

export interface CurriculumProgressionRepository {
  selection(
    ownerId: string,
    curriculumId: string,
    revision: number,
  ): Promise<ProgressionSelection | undefined>;
  selectionForDecision(
    ownerId: string,
    decisionId: string,
  ): Promise<ProgressionSelection | undefined>;
  applySelection(
    decision: ProgressionDecision,
    expectedRevision: number,
    at: string,
  ): Promise<ProgressionApplyReceipt>;
  /** Only trusted review/assessment adapters may use this private store. */
  attempts(
    ownerId: string,
    curriculumId: string,
  ): Promise<ReviewedCurriculumAttempt[]>;
  saveAttempt(
    attempt: ReviewedCurriculumAttempt,
  ): Promise<ReviewedCurriculumAttempt>;
  decision(
    ownerId: string,
    decisionId: string,
  ): Promise<ProgressionDecision | undefined>;
  saveDecision(decision: ProgressionDecision): Promise<ProgressionDecision>;
}

export class CurriculumProgressionStore extends Context.Tag(
  "@baymax/CurriculumProgressionStore",
)<CurriculumProgressionStore, CurriculumProgressionRepository>() {}

/** Trusted composition adapter. Never pass through HTTP-provided grades or evidence. */
export class CurriculumProgressionAuthority extends Context.Tag(
  "@baymax/CurriculumProgressionAuthority",
)<
  CurriculumProgressionAuthority,
  {
    snapshot(
      ownerId: string,
      curriculumId: string,
      at: string,
    ): Effect.Effect<ProgressionInput | undefined, LearningSessionError>;
    /**
     * Revalidate the decision, profile, lesson eligibility, evidence and expected
     * curriculum revision, then persist an immutable successor schedule in one
     * transaction. Preserve completed and pinned in-progress sessions.
     * The receipt is idempotent for the same decision.
     */
    apply(
      ownerId: string,
      decision: ProgressionDecision,
      expectedRevision: number,
    ): Effect.Effect<ProgressionApplyReceipt, LearningSessionError>;
  }
>() {}
