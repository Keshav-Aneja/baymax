import { z } from "zod";
import { FreeResponseAttempt } from "@baymax/contracts/learning-sessions/free-response";
export const responseAttemptRow = z
  .object({
    user_id: z.string(),
    attempt_id: z.string(),
    curriculum_id: z.string(),
    lesson_revision: z.string(),
    status: z.string(),
    definition: FreeResponseAttempt,
  })
  .refine(
    (row) =>
      row.user_id === row.definition.ownerId &&
      row.attempt_id === row.definition.attemptId &&
      row.curriculum_id === row.definition.binding.curriculumId &&
      row.lesson_revision === row.definition.binding.lessonRevision &&
      row.status === row.definition.status,
    "Free response record identity mismatch",
  );
