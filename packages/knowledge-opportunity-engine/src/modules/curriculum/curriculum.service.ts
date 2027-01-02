import { Context, Effect, Layer } from "effect";
import { randomUUID } from "node:crypto";
import {
  CurriculumDraft,
  CurriculumOutline,
  CurriculumRevision,
  type CurriculumConfirmation,
  type CurriculumBindEnvironment,
  type LearningEnvironmentBinding,
  type CurriculumProposal,
  type CurriculumReview,
  type CurriculumRequest,
} from "@baymax/contracts/knowledge-opportunities/curriculum";
import { CurriculumProposer, SubjectExpert } from "../../ports/curriculum.ts";
import { KnowledgeStore } from "../../ports/repository.ts";
import { LearnerReader } from "../../ports/learner-context.ts";
import { OpportunityError } from "../../shared/errors.ts";
import { attempt, now } from "../../shared/operation.ts";
import {
  CurriculumValidationError,
  relevantPreparation,
  respectsExclusions,
  scopeExpertSuggestion,
  validateOutline,
  bindLearningEnvironment,
  environmentWithinScope,
} from "./curriculum.policy.ts";
import { bindStudyDay } from "./curriculum-objective.policy.ts";
import { objectiveKey } from "../learning-planner/objective-identity.policy.ts";

const conflict = (message: string) =>
  new OpportunityError({ kind: "Conflict", message });
const notFound = () =>
  new OpportunityError({ kind: "NotFound", message: "Curriculum not found" });
const invalid = (message: string) =>
  new OpportunityError({ kind: "InvalidInput", message });

const makeCurricula = Effect.gen(function* () {
  const store = yield* KnowledgeStore;
  const learner = yield* LearnerReader;
  const proposer = yield* CurriculumProposer;
  const subjectExpert = yield* SubjectExpert;
  return {
    draft: (
      userId: string,
      input: CurriculumRequest,
    ): Effect.Effect<CurriculumProposal, OpportunityError> =>
      Effect.gen(function* () {
        const context = yield* learner.read(userId);
        const at = yield* now;
        if (
          !respectsExclusions(
            context,
            input.goal + " " + (input.projectPreference ?? ""),
          )
        )
          return {
            kind: "clarification",
            questions: [
              "The requested scope conflicts with an excluded topic. Choose an allowed learning goal.",
            ],
          };
        let previousOutline: CurriculumOutline | undefined;
        let previousEnvironment: LearningEnvironmentBinding | undefined;
        if (input.curriculumId) {
          const existing = yield* attempt("curriculum.read-for-edit", () =>
            store.curriculumRevision(userId, input.curriculumId ?? ""),
          );
          if (!existing) return yield* Effect.fail(notFound());
          if (existing.revision !== input.expectedRevision)
            return yield* Effect.fail(
              conflict("Curriculum changed; reload the current revision"),
            );
          if (existing.draft.request.goal !== input.goal)
            return yield* Effect.fail(
              invalid(
                "An edited curriculum must preserve its original goal; create a new curriculum for a different goal",
              ),
            );
          previousEnvironment = existing.draft.learningEnvironment;
          if (input.learningEnvironment === undefined && previousEnvironment)
            input = {
              ...input,
              learningEnvironment: previousEnvironment.selection,
            };
          const { finishLine, assumptions, milestones, studyDays, backlog } =
            existing.draft;
          previousOutline = CurriculumOutline.parse({
            finishLine,
            assumptions,
            milestones,
            studyDays,
            backlog,
          });
        }
        if (
          input.learningEnvironment &&
          !environmentWithinScope(context, input.learningEnvironment)
        )
          return {
            kind: "clarification",
            questions: [
              "The selected learning environment conflicts with an excluded topic. Choose another environment or clear the selection.",
            ],
          };
        const learningEnvironment = yield* Effect.try({
          try: () =>
            input.learningEnvironment
              ? bindLearningEnvironment(
                  userId,
                  input.learningEnvironment,
                  at,
                  previousEnvironment,
                )
              : undefined,
          catch: () =>
            invalid(
              "The reported learning environment observation is not valid",
            ),
        });
        const preparation = relevantPreparation(context, input);
        const expertSuggestion = yield* subjectExpert.suggest(
          input,
          preparation,
        );
        const expert = yield* Effect.try({
          try: () => scopeExpertSuggestion(expertSuggestion, context),
          catch: () =>
            invalid(
              "Subject-expert advice conflicts with the allowed learning scope",
            ),
        });
        let feedback: string | undefined;
        const reviewHistory: CurriculumReview[] = [];
        for (let tries = 0; tries < 3; tries += 1) {
          const proposal = yield* proposer.propose(
            input,
            preparation,
            feedback,
            previousOutline,
            expert,
          );
          if (proposal.kind !== "draft") return proposal;
          const valid = yield* Effect.either(
            Effect.try({
              try: () =>
                validateOutline(proposal.outline, input, context, true),
              catch: (cause) =>
                cause instanceof CurriculumValidationError
                  ? cause.message
                  : "Proposal did not match curriculum policy",
            }),
          );
          if (valid._tag === "Left") {
            feedback = valid.left;
            previousOutline = proposal.outline;
            continue;
          }
          const review = yield* proposer.review(
            input,
            preparation,
            valid.right,
          );
          reviewHistory.push(review);
          if (
            !review.useful ||
            review.score < 8 ||
            review.issues.some((issue) => issue.severity !== "minor")
          ) {
            feedback =
              "Independent teaching review requested improvements: " +
              review.summary +
              " " +
              review.issues
                .map((issue) => issue.area + ": " + issue.repair)
                .join("; ");
            previousOutline = proposal.outline;
            continue;
          }
          const draft = CurriculumDraft.parse({
            ...valid.right,
            review,
            reviewHistory,
            subjectExpert: expert,
            ...(learningEnvironment ? { learningEnvironment } : {}),
            id: "draft-" + randomUUID(),
            curriculumId: input.curriculumId ?? "curriculum-" + randomUUID(),
            expectedRevision: input.expectedRevision ?? 0,
            request: input,
            profileVersion: context.profile.version,
            createdAt: at,
            policyVersion: "curriculum-planner-v3",
          });
          yield* attempt("curriculum.save-draft", () =>
            store.transaction(async (tx) => {
              await tx.assertCurriculumProfile(userId, context.profile.version);
              await tx.saveCurriculumDraft(userId, draft);
            }),
          );
          return { kind: "draft", draft };
        }
        return yield* Effect.fail(
          invalid(
            "Curriculum planner could not produce a valid schedule: " +
              (feedback ?? "unknown validation issue"),
          ),
        );
      }),
    confirm: (userId: string, input: CurriculumConfirmation) =>
      Effect.gen(function* () {
        const context = yield* learner.read(userId);
        const at = yield* now;
        return yield* attempt("curriculum.confirm", () =>
          store.transaction(async (tx) => {
            const replay = await tx.curriculumConfirmation(
              userId,
              input.idempotencyKey,
            );
            if (replay) {
              if (JSON.stringify(replay.input) !== JSON.stringify(input))
                throw conflict(
                  "Idempotency key was reused with a different request",
                );
              return replay.revision;
            }
            const draft = await tx.curriculumDraft(userId, input.draftId);
            if (!draft) throw notFound();
            if (
              !draft.review ||
              !draft.review.useful ||
              draft.review.score < 8 ||
              draft.review.issues.some((issue) => issue.severity !== "minor")
            )
              throw conflict(
                "Curriculum draft must pass the current independent review before confirmation",
              );
            if (draft.expectedRevision !== input.expectedRevision)
              throw conflict("Draft was prepared for a different revision");
            const current = await tx.curriculumRevision(
              userId,
              draft.curriculumId,
            );
            if ((current?.revision ?? 0) !== input.expectedRevision)
              throw conflict("Curriculum revision is stale");
            if (context.profile.version !== draft.profileVersion)
              throw conflict("Learner context changed; regenerate the draft");
            await tx.assertCurriculumProfile(userId, draft.profileVersion);
            // Revalidate persisted proposal, but use semantic IDs already remapped
            // by the draft policy. No model invocation happens inside this transaction.
            const { plan, objective, binding } = bindStudyDay(
              userId,
              draft,
              context,
              at,
              1,
            );
            await tx.saveLearningPlan(plan);
            await tx.saveObjectivePlan(userId, plan.id, objective);
            const revision = CurriculumRevision.parse({
              curriculumId: draft.curriculumId,
              revision: input.expectedRevision + 1,
              draft,
              confirmedAt: at,
              binding,
            });
            await tx.saveCurriculumRevision(userId, revision, input);
            await tx.saveCurriculumDayBinding(
              userId,
              revision.curriculumId,
              revision.revision,
              binding,
            );
            return revision;
          }),
        );
      }),
    /** Owner-confirmed environment change produces a new immutable revision of
     * the existing approved outline. It does not certify setup or rerun planning. */
    bindEnvironment: (
      userId: string,
      curriculumId: string,
      input: CurriculumBindEnvironment,
    ) =>
      Effect.gen(function* () {
        const context = yield* learner.read(userId);
        const at = yield* now;
        const confirmation: CurriculumConfirmation = {
          draftId: objectiveKey("environment-draft", [
            userId,
            curriculumId,
            input.expectedRevision,
            JSON.stringify(input.selection),
          ]),
          expectedRevision: input.expectedRevision,
          idempotencyKey: input.idempotencyKey,
        };
        return yield* attempt("curriculum.bind-environment", () =>
          store.transaction(async (tx) => {
            const replay = await tx.curriculumConfirmation(
              userId,
              input.idempotencyKey,
            );
            if (replay) {
              if (JSON.stringify(replay.input) !== JSON.stringify(confirmation))
                throw conflict(
                  "Idempotency key was reused with a different request",
                );
              return replay.revision;
            }
            const current = await tx.curriculumRevision(userId, curriculumId);
            if (!current) throw notFound();
            if (current.revision !== input.expectedRevision)
              throw conflict("Curriculum revision is stale");
            if (context.profile.version !== current.draft.profileVersion)
              throw conflict("Learner context changed; regenerate the draft");
            if (
              !current.draft.review ||
              !current.draft.review.useful ||
              current.draft.review.score < 8 ||
              current.draft.review.issues.some((i) => i.severity !== "minor")
            )
              throw conflict("Curriculum must already pass independent review");
            if (
              input.selection &&
              !environmentWithinScope(context, input.selection)
            )
              throw invalid(
                "Selected environment conflicts with an excluded topic",
              );
            let learningEnvironment: LearningEnvironmentBinding | undefined;
            try {
              if (input.selection)
                learningEnvironment = bindLearningEnvironment(
                  userId,
                  input.selection,
                  at,
                  current.draft.learningEnvironment,
                );
            } catch {
              throw invalid(
                "The reported learning environment observation is not valid",
              );
            }
            await tx.assertCurriculumProfile(
              userId,
              current.draft.profileVersion,
            );
            // The previous approved outline and review are immutable. Environment
            // status is owner-reported, not a new feasibility or mastery verdict.
            const previousDraft = { ...current.draft };
            delete previousDraft.learningEnvironment;
            const draft = CurriculumDraft.parse({
              ...previousDraft,
              id: confirmation.draftId,
              expectedRevision: input.expectedRevision,
              request: {
                ...previousDraft.request,
                curriculumId,
                expectedRevision: input.expectedRevision,
                learningEnvironment: input.selection,
              },
              ...(learningEnvironment ? { learningEnvironment } : {}),
              createdAt: at,
            });
            await tx.saveCurriculumDraft(userId, draft);
            const { plan, objective, binding } = bindStudyDay(
              userId,
              draft,
              context,
              at,
              1,
            );
            await tx.saveLearningPlan(plan);
            await tx.saveObjectivePlan(userId, plan.id, objective);
            const revision = CurriculumRevision.parse({
              curriculumId,
              revision: current.revision + 1,
              draft,
              confirmedAt: at,
              binding,
            });
            await tx.saveCurriculumRevision(userId, revision, confirmation);
            await tx.saveCurriculumDayBinding(
              userId,
              curriculumId,
              revision.revision,
              binding,
            );
            return revision;
          }),
        );
      }),
    bindDay: (
      userId: string,
      curriculumId: string,
      expectedRevision: number,
      ordinal: number,
    ) =>
      Effect.gen(function* () {
        const context = yield* learner.read(userId);
        const at = yield* now;
        return yield* attempt("curriculum.bind-day", () =>
          store.transaction(async (tx) => {
            const current = await tx.curriculumRevision(userId, curriculumId);
            if (!current) throw notFound();
            if (current.revision !== expectedRevision)
              throw conflict("Curriculum revision is stale");
            const existing = await tx.curriculumDayBinding(
              userId,
              curriculumId,
              expectedRevision,
              ordinal,
            );
            if (existing) return existing;
            if (!current.draft.studyDays.some((day) => day.ordinal === ordinal))
              throw notFound();
            if (context.profile.version !== current.draft.profileVersion)
              throw conflict("Learner context changed; regenerate the draft");
            await tx.assertCurriculumProfile(
              userId,
              current.draft.profileVersion,
            );
            const { plan, objective, binding } = bindStudyDay(
              userId,
              current.draft,
              context,
              at,
              ordinal,
            );
            await tx.saveLearningPlan(plan);
            await tx.saveObjectivePlan(userId, plan.id, objective);
            await tx.saveCurriculumDayBinding(
              userId,
              curriculumId,
              expectedRevision,
              binding,
            );
            return binding;
          }),
        );
      }),
    read: (userId: string, id: string, revision?: number) =>
      attempt("curriculum.read", async () => {
        const found = await store.curriculumRevision(userId, id, revision);
        if (!found) throw notFound();
        return found;
      }),
    list: (userId: string) =>
      attempt("curriculum.list", () => store.curriculumList(userId)),
  };
});
export class Curricula extends Context.Tag("@baymax/Curricula")<
  Curricula,
  Effect.Effect.Success<typeof makeCurricula>
>() {
  static readonly layer = Layer.effect(this, makeCurricula);
}
