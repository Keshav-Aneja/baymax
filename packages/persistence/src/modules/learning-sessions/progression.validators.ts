import { z } from "zod";
import {
  ProgressionDecision,
  ReviewedCurriculumAttempt,
  ProgressionSelection,
} from "@baymax/contracts/learning-sessions/progression";

export const progressionDecisionRow = z
  .object({
    user_id: z.string(),
    decision_id: z.string(),
    curriculum_id: z.string(),
    curriculum_revision: z.number().int().positive(),
    definition: ProgressionDecision,
  })
  .refine(
    (row) =>
      row.user_id === row.definition.ownerId &&
      row.decision_id === row.definition.decisionId &&
      row.curriculum_id === row.definition.curriculumId &&
      row.curriculum_revision === row.definition.curriculumRevision,
    "Progression decision identity mismatch",
  );

export const reviewedAttemptRow = z
  .object({
    user_id: z.string(),
    evidence_id: z.string(),
    curriculum_id: z.string(),
    curriculum_revision: z.number().int().positive(),
    lesson_revision: z.string(),
    definition: ReviewedCurriculumAttempt,
  })
  .refine(
    (row) =>
      row.user_id === row.definition.ownerId &&
      row.evidence_id === row.definition.evidenceId &&
      row.curriculum_id === row.definition.curriculumId &&
      row.curriculum_revision === row.definition.curriculumRevision &&
      row.lesson_revision === row.definition.lessonRevision,
    "Reviewed attempt identity mismatch",
  );

export const progressionSelectionRow = z
  .object({
    user_id: z.string(),
    curriculum_id: z.string(),
    curriculum_revision: z.number().int().positive(),
    selection_version: z.number().int().positive(),
    decision_id: z.string(),
    definition: ProgressionSelection,
  })
  .refine(
    (row) =>
      row.user_id === row.definition.ownerId &&
      row.curriculum_id === row.definition.curriculumId &&
      row.curriculum_revision === row.definition.curriculumRevision &&
      row.selection_version === row.definition.selectionVersion &&
      row.decision_id === row.definition.decisionId,
    "Next session choice identity mismatch",
  );
export const curriculumPointerRow = z.object({
  current_revision: z.number().int().positive(),
});
export const reviewedEvidenceIdRow = z.object({ evidence_id: z.string() });
