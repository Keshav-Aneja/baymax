import { z } from "zod";
import {
  StoredMaterial,
  SessionSnapshot,
  SessionEvent,
} from "@baymax/contracts/learning-sessions";
export const materialRow = z
  .object({
    user_id: z.string(),
    id: z.string(),
    revision: z.string(),
    plan_version: z.string(),
    question_id: z.string(),
    definition: StoredMaterial,
  })
  .refine(
    (r) =>
      r.definition.ownerId === r.user_id &&
      r.definition.material.id === r.id &&
      r.definition.material.revision === r.revision &&
      r.definition.material.planVersion === r.plan_version &&
      r.definition.material.checkId === r.question_id,
    "Material identity mismatch",
  );
export const sessionRow = z
  .object({
    user_id: z.string(),
    id: z.string(),
    run_id: z.string(),
    material_id: z.string(),
    material_revision: z.string(),
    question_id: z.string(),
    profile_version: z.number().int(),
    definition: SessionSnapshot,
  })
  .refine(
    (r) =>
      r.definition.ownerId === r.user_id &&
      r.definition.id === r.id &&
      r.definition.runId === r.run_id &&
      r.definition.materialId === r.material_id &&
      r.definition.materialRevision === r.material_revision &&
      r.definition.questionId === r.question_id &&
      r.definition.profileVersion === r.profile_version,
    "Session identity mismatch",
  );
export const sessionEventRow = z
  .object({
    user_id: z.string(),
    id: z.string(),
    session_id: z.string(),
    kind: z.string(),
    assessment_event_id: z.string().nullable(),
    definition: SessionEvent,
  })
  .refine(
    (r) =>
      r.definition.ownerId === r.user_id &&
      r.definition.id === r.id &&
      r.definition.sessionId === r.session_id &&
      r.definition.kind === r.kind &&
      (r.definition.kind === "result"
        ? r.definition.eventId === r.assessment_event_id
        : r.assessment_event_id === null),
    "Event identity mismatch",
  );
