import { z } from "zod";
import { LessonFinding } from "@baymax/contracts/learning-sessions/lesson-draft";
import { Id } from "@baymax/contracts/user-preference-engine/identity";

export const CurriculumDayRequest = z
  .object({
    expectedRevision: z.number().int().positive(),
    ordinal: z.number().int().min(1).max(7),
    modelConsent: z.literal(true),
    unitId: Id.optional(),
    priorRunId: Id.optional(),
    requestKey: Id.optional(),
    reviewFindings: LessonFinding.array().max(12).optional(),
  })
  .strict()
  .refine(
    (v) => !v.reviewFindings?.length || v.priorRunId !== undefined,
    "Review feedback requires an exact prior draft",
  );
export type CurriculumDayRequest = z.infer<typeof CurriculumDayRequest>;
export const CurriculumDayParams = z.object({ id: Id });
export const CurriculumLessonParams = z.object({
  id: Id,
  ordinal: z.coerce.number().int().min(1).max(7),
});
export const CurriculumLessonApproval = z
  .object({
    expectedRevision: z.number().int().positive(),
    runId: Id,
    unitId: Id.optional(),
    draftRevision: Id,
    idempotencyKey: Id,
  })
  .strict();
export type CurriculumLessonApproval = z.infer<typeof CurriculumLessonApproval>;

export const CurriculumLessonReadQuery = z
  .object({ runId: Id.optional(), unitId: Id.optional() })
  .strict();
