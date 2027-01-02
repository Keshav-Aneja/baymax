import {
  ApprovedExerciseBinding,
  FreeResponseReceipt,
  type FreeResponseAttempt,
  type ResponseFeedbackProposal,
} from "@baymax/contracts/learning-sessions/free-response";
import { ReviewedCurriculumAttempt } from "@baymax/contracts/learning-sessions/progression";
import { key, normalize } from "../../shared/identity.policy.ts";

export const freeResponsePolicy = "free-response-advisory-v1";
export function exerciseRubricRevision(
  binding: Pick<
    ApprovedExerciseBinding,
    "criteria" | "prompt" | "referenceAnswer" | "gradingRubric"
  >,
) {
  return key("rubric", [
    binding.criteria,
    binding.prompt,
    binding.referenceAnswer,
    binding.gradingRubric,
  ]);
}
export function exerciseVariantFingerprint(
  binding: Pick<ApprovedExerciseBinding, "criteria" | "prompt">,
) {
  return key("exercise", [
    normalize(binding.prompt),
    binding.criteria.map((criterion) => criterion.meaningRevision).sort(),
  ]);
}
export function bindApprovedExercise(
  input: Omit<ApprovedExerciseBinding, "rubricRevision" | "variantFingerprint">,
): ApprovedExerciseBinding {
  return ApprovedExerciseBinding.parse({
    ...input,
    rubricRevision: exerciseRubricRevision(input),
    variantFingerprint: exerciseVariantFingerprint(input),
  });
}
export function validBinding(binding: ApprovedExerciseBinding) {
  return (
    binding.rubricRevision === exerciseRubricRevision(binding) &&
    binding.variantFingerprint === exerciseVariantFingerprint(binding)
  );
}
export function bindingStillMatches(
  pinned: ApprovedExerciseBinding,
  current: ApprovedExerciseBinding,
) {
  return (
    validBinding(pinned) &&
    validBinding(current) &&
    key("exercise-binding", pinned) === key("exercise-binding", current)
  );
}
export const answerRevision = (
  ownerId: string,
  attemptId: string,
  binding: ApprovedExerciseBinding,
  answer: string,
) =>
  key("answer", [
    ownerId,
    attemptId,
    binding.lessonRevision,
    binding.rubricRevision,
    answer,
  ]);

export function validateFeedback(
  proposal: ResponseFeedbackProposal,
  binding: ApprovedExerciseBinding,
) {
  const expected = new Set(binding.criteria.map((criterion) => criterion.id));
  return (
    proposal.scores.length === binding.criteria.length &&
    new Set(proposal.scores.map((score) => score.criterionId)).size ===
      expected.size &&
    proposal.scores.every((score) => expected.has(score.criterionId))
  );
}

export function toFreeResponseReceipt(
  record: FreeResponseAttempt,
): FreeResponseReceipt {
  const hasAdvice =
    record.status === "advice-ready" || record.status === "reviewed";
  return FreeResponseReceipt.parse({
    attemptId: record.attemptId,
    lessonRevision: record.binding.lessonRevision,
    ...(record.binding.unitId
      ? {
          unitId: record.binding.unitId,
          unitRevision: record.binding.unitRevision,
        }
      : {}),
    rubricRevision: record.binding.rubricRevision,
    answerRevision: record.answerRevision,
    submittedAt: record.submittedAt,
    status: record.status,
    ...(hasAdvice
      ? {
          adviceRevision: record.advice.revision,
          feedback: {
            scores: record.advice.scores,
            summary: record.advice.summary,
          },
        }
      : {}),
    ...(record.status === "reviewed"
      ? { evidenceId: record.evidence.evidenceId }
      : {}),
    ...(record.status === "advice-blocked" ? { reason: record.reason } : {}),
  });
}

export function ownerReviewEvidence(
  record: Extract<FreeResponseAttempt, { status: "advice-ready" }>,
) {
  const binding = record.binding;
  const scores = binding.criteria.map((criterion) => ({
    criterionId: criterion.id,
    meaningRevision: criterion.meaningRevision,
    result:
      record.advice.scores.find((score) => score.criterionId === criterion.id)
        ?.result ?? "uncertain",
  }));
  const attestation = key("review", [
    record.ownerId,
    record.attemptId,
    record.answerRevision,
    binding.rubricRevision,
    record.advice.revision,
  ]);
  const base = {
    evidenceId: key("reviewed-attempt", [attestation]),
    ownerId: record.ownerId,
    curriculumId: binding.curriculumId,
    curriculumRevision: binding.curriculumRevision,
    outcomeId: binding.outcomeId,
    meaningRevision: binding.meaningRevision,
    lessonRevision: binding.lessonRevision,
    ...(binding.unitId
      ? { unitId: binding.unitId, unitRevision: binding.unitRevision }
      : {}),
    rubricRevision: binding.outcomeRubricRevision,
    exerciseRubricRevision: binding.rubricRevision,
    sessionId: binding.sessionId,
    taskVariantId: binding.taskVariantId,
    variantFingerprint: binding.variantFingerprint,
    attemptedAt: record.submittedAt,
    hintCount: binding.hintCount,
    reviewerAttestationId: attestation,
    scores,
  };
  return ReviewedCurriculumAttempt.parse(
    binding.kind === "formative"
      ? { ...base, kind: "formative" }
      : {
          ...base,
          kind: binding.kind,
          taskNovelty: binding.taskNovelty,
          materiallyDifferent: binding.materiallyDifferent,
        },
  );
}
