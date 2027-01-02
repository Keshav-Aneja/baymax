import { Context, type Effect } from "effect";
import type { LearningSessionError } from "../shared/errors.ts";
import type {
  InstructionalOwnerReview,
  LessonDraft,
  StoredInstructionalDraft,
} from "@baymax/contracts/learning-sessions/lesson-draft";

export interface InstructionalDraftRepository {
  transaction<A>(
    work: (tx: InstructionalDraftRepository) => Promise<A>,
  ): Promise<A>;
  find(
    ownerId: string,
    runId: string,
  ): Promise<StoredInstructionalDraft | undefined>;
  save(value: StoredInstructionalDraft): Promise<void>;
  approvedRuns(
    ownerId: string,
    curriculumId: string,
    lessonRevision?: string,
  ): Promise<StoredInstructionalDraft[]>;
  findReview(
    ownerId: string,
    runId: string,
    revision: string,
  ): Promise<InstructionalOwnerReview | undefined>;
  saveReview(value: InstructionalOwnerReview): Promise<void>;
}

export class InstructionalDraftStore extends Context.Tag(
  "@baymax/InstructionalDraftStore",
)<InstructionalDraftStore, InstructionalDraftRepository>() {}

// Application composition owns current curriculum and exact corpus lookup.
// A draft or LLM review is never the source of approval authority.
export class InstructionalDraftAuthority extends Context.Tag(
  "@baymax/InstructionalDraftAuthority",
)<
  InstructionalDraftAuthority,
  {
    readonly revalidate: (
      ownerId: string,
      draft: LessonDraft,
    ) => Effect.Effect<string | undefined, LearningSessionError>;
  }
>() {}
