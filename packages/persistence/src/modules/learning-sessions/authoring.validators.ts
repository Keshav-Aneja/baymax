import { z } from "zod";
import {
  InstructionalOwnerReview,
  StoredInstructionalDraft,
} from "@baymax/contracts/learning-sessions/lesson-draft";
export const draftRow = z
  .object({
    user_id: z.string(),
    run_id: z.string(),
    definition: StoredInstructionalDraft,
  })
  .refine(
    (r) =>
      r.definition.ownerId === r.user_id && r.definition.runId === r.run_id,
    "Draft identity mismatch",
  );
export const ownerReviewRow = z
  .object({
    user_id: z.string(),
    run_id: z.string(),
    revision: z.string(),
    material_id: z.string().nullable(),
    material_revision: z.string().nullable(),
    definition: InstructionalOwnerReview,
  })
  .refine(
    (r) =>
      r.definition.ownerId === r.user_id &&
      r.definition.runId === r.run_id &&
      r.definition.revision === r.revision &&
      (r.definition.material?.id ?? null) === r.material_id &&
      (r.definition.material?.revision ?? null) === r.material_revision,
    "Review identity mismatch",
  );
