import { Context, Effect, Layer } from "effect";
import {
  ApprovedExerciseBinding,
  FreeResponseAttempt,
  ResponseFeedbackProposal,
  type FreeResponseAdviceRequest,
  type FreeResponseReviewRequest,
  type FreeResponseSubmission,
} from "@baymax/contracts/learning-sessions/free-response";
import { conflict, missing } from "../../shared/errors.ts";
import { key } from "../../shared/identity.policy.ts";
import { attempt, now } from "../../shared/operation.ts";
import {
  answerRevision,
  bindingStillMatches,
  freeResponsePolicy,
  ownerReviewEvidence,
  toFreeResponseReceipt,
  validBinding,
  validateFeedback,
} from "./free-response.policy.ts";
import {
  FreeResponseAdvisor,
  FreeResponseAuthority,
  FreeResponseStore,
} from "./free-response.ports.ts";

const makeFreeResponses = Effect.gen(function* () {
  const store = yield* FreeResponseStore,
    authority = yield* FreeResponseAuthority,
    advisor = yield* FreeResponseAdvisor;
  const read = (ownerId: string, id: string) =>
    Effect.gen(function* () {
      const found = yield* attempt("free-response.read", () =>
        store.read(ownerId, id),
      );
      if (!found) return yield* Effect.fail(missing("Attempt not found"));
      if (found.ownerId !== ownerId || found.attemptId !== id)
        return yield* Effect.fail(conflict("Attempt owner binding mismatch"));
      return found;
    });
  const current = (
    ownerId: string,
    curriculumId: string,
    revision: string,
    unitId?: string,
  ) =>
    Effect.gen(function* () {
      const raw = yield* authority.approvedExercise(
        ownerId,
        curriculumId,
        revision,
        unitId,
      );
      const parsed = ApprovedExerciseBinding.safeParse(raw);
      if (
        !parsed.success ||
        parsed.data.ownerId !== ownerId ||
        parsed.data.curriculumId !== curriculumId ||
        parsed.data.lessonRevision !== revision ||
        parsed.data.unitId !== unitId ||
        !validBinding(parsed.data)
      )
        return yield* Effect.fail(
          conflict("Approved exercise is missing, changed, or not current"),
        );
      return parsed.data;
    });
  const recheck = (record: FreeResponseAttempt) =>
    Effect.gen(function* () {
      const binding = yield* current(
        record.ownerId,
        record.binding.curriculumId,
        record.binding.lessonRevision,
        record.binding.unitId,
      );
      if (!bindingStillMatches(record.binding, binding))
        return yield* Effect.fail(
          conflict(
            "The exercise or grading rubric changed; the original attempt remains historical",
          ),
        );
    });
  return {
    read: (ownerId: string, id: string) =>
      Effect.map(read(ownerId, id), toFreeResponseReceipt),
    submit: (
      ownerId: string,
      curriculumId: string,
      input: FreeResponseSubmission,
    ) =>
      Effect.gen(function* () {
        const prior = yield* attempt("free-response.existing", () =>
          store.read(ownerId, input.attemptId),
        );
        if (prior) {
          if (
            prior.binding.curriculumId !== curriculumId ||
            prior.binding.lessonRevision !== input.lessonRevision ||
            prior.binding.unitId !== input.unitId ||
            prior.answer !== input.answer
          )
            return yield* Effect.fail(
              conflict("Attempt ID already binds a different answer or lesson"),
            );
          return toFreeResponseReceipt(prior);
        }
        const binding = yield* current(
          ownerId,
          curriculumId,
          input.lessonRevision,
          input.unitId,
        );
        const at = yield* now;
        const record: Extract<FreeResponseAttempt, { status: "submitted" }> = {
          ownerId,
          attemptId: input.attemptId,
          binding,
          answer: input.answer,
          answerRevision: answerRevision(
            ownerId,
            input.attemptId,
            binding,
            input.answer,
          ),
          submittedAt: at,
          status: "submitted",
        };
        return toFreeResponseReceipt(
          yield* attempt("free-response.submit", () => store.submit(record)),
        );
      }),
    advise: (ownerId: string, id: string, input: FreeResponseAdviceRequest) =>
      Effect.gen(function* () {
        if (input.modelConsent !== true)
          return yield* Effect.fail(
            conflict("Explicit model consent is required"),
          );
        const record = yield* read(ownerId, id);
        if (record.status === "advice-ready" || record.status === "reviewed")
          return toFreeResponseReceipt(record);
        yield* recheck(record);
        const at = yield* now;
        const claimed = yield* attempt("free-response.claim", () =>
          store.claim(ownerId, id, input.requestId, at),
        );
        if (!claimed.claimed) return toFreeResponseReceipt(claimed.record);
        const active = claimed.record;
        if (active.status !== "grading" || active.requestId !== input.requestId)
          return yield* Effect.fail(conflict("Advice claim mismatch"));
        const advised = yield* Effect.either(
          advisor.advise(active.binding, active.answer),
        );
        const validated =
          advised._tag === "Right"
            ? ResponseFeedbackProposal.safeParse(advised.right)
            : undefined;
        const feedback =
          validated?.success && validateFeedback(validated.data, active.binding)
            ? validated.data
            : undefined;
        const finishedAt = yield* now;
        // Check current approval again before recording advice. A changed lesson
        // blocks the advisory but preserves the original private attempt.
        const stillCurrent = yield* Effect.either(recheck(active));
        const base = {
          ownerId: active.ownerId,
          attemptId: active.attemptId,
          binding: active.binding,
          answer: active.answer,
          answerRevision: active.answerRevision,
          submittedAt: active.submittedAt,
          requestId: active.requestId,
        };
        const settled: Extract<
          FreeResponseAttempt,
          { status: "advice-ready" | "advice-blocked" }
        > =
          feedback && stillCurrent._tag === "Right"
            ? {
                ...base,
                status: "advice-ready",
                advice: {
                  ...feedback,
                  revision: key("advice", [
                    active.answerRevision,
                    active.binding.rubricRevision,
                    freeResponsePolicy,
                    feedback,
                  ]),
                  policyVersion: freeResponsePolicy,
                  advisedAt: finishedAt,
                },
              }
            : {
                ...base,
                status: "advice-blocked",
                reason:
                  stillCurrent._tag === "Left"
                    ? "Exercise approval changed; the recorded attempt was not graded."
                    : "The model did not return an admissible criterion review. Retry explicitly with a new advice request ID.",
              };
        return toFreeResponseReceipt(
          yield* attempt("free-response.settle", () => store.settle(settled)),
        );
      }),
    review: (ownerId: string, id: string, input: FreeResponseReviewRequest) =>
      Effect.gen(function* () {
        const record = yield* read(ownerId, id);
        if (
          (record.status !== "advice-ready" && record.status !== "reviewed") ||
          input.approved !== true ||
          record.answerRevision !== input.answerRevision ||
          record.binding.rubricRevision !== input.rubricRevision ||
          record.advice.revision !== input.adviceRevision
        )
          return yield* Effect.fail(
            conflict(
              "Approval must match the exact answer, rubric and advisory revision",
            ),
          );
        if (record.status === "reviewed") return toFreeResponseReceipt(record);
        yield* recheck(record);
        const at = yield* now;
        const evidence = ownerReviewEvidence(record);
        const reviewed: Extract<FreeResponseAttempt, { status: "reviewed" }> = {
          ...record,
          status: "reviewed",
          reviewedAt: at,
          evidence,
        };
        return toFreeResponseReceipt(
          yield* attempt("free-response.review", () => store.review(reviewed)),
        );
      }),
  };
});
export class FreeResponses extends Context.Tag("@baymax/FreeResponses")<
  FreeResponses,
  Effect.Effect.Success<typeof makeFreeResponses>
>() {
  static readonly layer = Layer.effect(this, makeFreeResponses);
}
