import { Context, Effect, Layer } from "effect";
import {
  InstructionalReviewRequest,
  StoredInstructionalDraft,
  LessonPublicView,
  type InstructionalOwnerReview,
  type LessonAuthoringResult,
  type LessonDraft,
} from "@baymax/contracts/learning-sessions/lesson-draft";
import {
  InstructionalDraftStore,
  InstructionalDraftAuthority,
} from "../../ports/instructional-drafts.ts";
import { Materials } from "../materials/materials.service.ts";
import { attempt, now } from "../../shared/operation.ts";
import { conflict, invalid, missing } from "../../shared/errors.ts";
import { key } from "../../shared/identity.policy.ts";
import { lessonPublicView } from "./authoring.policy.ts";
import { linkedMaterialError } from "./draft-review.policy.ts";

export {
  InstructionalDraftStore,
  InstructionalDraftAuthority,
  type InstructionalDraftRepository,
} from "../../ports/instructional-drafts.ts";
export { exactReviewedTexts } from "./draft-review.policy.ts";
const same = (a: unknown, b: unknown) =>
  // JSON may be reconstructed from jsonb in a different key order.
  key("draft-comparison", [a]) === key("draft-comparison", [b]);
const exactCorpusBound = (draft: LessonDraft) =>
  draft.evidence.every(
    (e) =>
      e.documentId !== undefined &&
      e.contentHash !== undefined &&
      e.start !== undefined &&
      e.end !== undefined &&
      typeof e.version === "number" &&
      e.end - e.start === e.excerpt.length,
  );

const make = Effect.gen(function* () {
  const repo = yield* InstructionalDraftStore;
  const authority = yield* InstructionalDraftAuthority;
  const materials = yield* Materials;
  const revalidate = (
    ownerId: string,
    draft: LessonDraft,
    material?: { id: string; revision: string },
  ) =>
    Effect.gen(function* () {
      if (draft.session.ordinal === undefined)
        return "Draft lacks an exact curriculum study-day binding.";
      if (!exactCorpusBound(draft))
        return "Draft lacks exact versioned and scoped corpus spans.";
      const stale = yield* authority.revalidate(ownerId, draft);
      if (stale) return stale;
      if (material) {
        if (draft.session.unitId)
          return "A compact unit cannot link to legacy whole-day material approval.";
        const approved = yield* materials.approvedForPlan(
          ownerId,
          draft.session.objectiveRevision,
        );
        const target = approved.find(
          (v) =>
            v.stored.material.id === material.id &&
            v.stored.material.revision === material.revision,
        );
        if (!target)
          return "Current authoritative material/assessment registration is missing or no longer valid.";
        return linkedMaterialError(draft, target);
      }
      return undefined;
    });
  const approvedDraft = (ownerId: string, runId: string) =>
    Effect.gen(function* () {
      const record = yield* attempt("draft.approved.read", () =>
        repo.find(ownerId, runId),
      );
      const draft = record?.result.draft;
      if (!record || !draft || !lessonPublicView(record.result))
        return undefined;
      const review = yield* attempt("draft.approved.review", () =>
        repo.findReview(ownerId, runId, draft.revision),
      );
      if (!review || review.disposition === "rejected") return undefined;
      const stale = yield* revalidate(ownerId, draft, review.material);
      return stale ? undefined : draft;
    });
  const approvedForCurriculum = (
    ownerId: string,
    curriculumId: string,
    lessonRevision?: string,
    scope:
      | { kind: "legacy" }
      | { kind: "unit"; unitId?: string; unitRevision?: string } = {
      kind: "legacy",
    },
  ) =>
    Effect.gen(function* () {
      const runs = yield* attempt("draft.approved.curriculum", () =>
        repo.approvedRuns(ownerId, curriculumId, lessonRevision),
      );
      const drafts: LessonDraft[] = [];
      const seen = new Set<string>();
      for (const run of runs) {
        const draft = yield* approvedDraft(ownerId, run.runId);
        if (
          !draft ||
          (scope.kind === "legacy"
            ? draft.session.unitId !== undefined
            : !draft.session.unitId ||
              (scope.unitId !== undefined &&
                draft.session.unitId !== scope.unitId) ||
              (scope.unitRevision !== undefined &&
                draft.session.unitRevision !== scope.unitRevision)) ||
          draft.session.curriculumId !== curriculumId ||
          (lessonRevision !== undefined && draft.revision !== lessonRevision) ||
          seen.has(draft.revision)
        )
          continue;
        seen.add(draft.revision);
        drafts.push(draft);
      }
      return drafts;
    });
  return {
    archive: (ownerId: string, runId: string, result: LessonAuthoringResult) =>
      Effect.gen(function* () {
        const createdAt = yield* now;
        const value = StoredInstructionalDraft.parse({
          ownerId,
          runId,
          createdAt,
          result,
        });
        if (
          result.status === "eligible-for-owner-review" &&
          !lessonPublicView(result)
        )
          return yield* Effect.fail(
            invalid(
              "Instructional draft does not have an exact passing review.",
            ),
          );
        return yield* attempt("draft.archive", () =>
          repo.transaction(async (tx) => {
            const prior = await tx.find(ownerId, runId);
            if (prior) {
              if (!same(prior.result, result))
                throw conflict(
                  "Authoring run already exists with different content.",
                );
              return prior;
            }
            await tx.save(value);
            return value;
          }),
        );
      }),
    get: (ownerId: string, runId: string) =>
      attempt("draft.get", () => repo.find(ownerId, runId)),
    // Authoritative private input for a separate learner assessment workflow, never a public response.
    approved: approvedDraft,
    approvedForCurriculum: (ownerId: string, curriculumId: string) =>
      approvedForCurriculum(ownerId, curriculumId),
    approvedForRevision: (
      ownerId: string,
      curriculumId: string,
      lessonRevision: string,
    ) =>
      approvedForCurriculum(ownerId, curriculumId, lessonRevision).pipe(
        Effect.map((drafts) => drafts[0]),
      ),
    // Dedicated compact-unit authority: never mixes legacy whole-day results.
    // Every returned row passes the same exact owner/current evidence revalidation.
    approvedForUnit: (
      ownerId: string,
      curriculumId: string,
      unitId: string,
      unitRevision: string,
    ) =>
      approvedForCurriculum(ownerId, curriculumId, undefined, {
        kind: "unit",
        unitId,
        unitRevision,
      }),
    approvedUnitForRevision: (
      ownerId: string,
      curriculumId: string,
      unitId: string,
      lessonRevision: string,
    ) =>
      approvedForCurriculum(ownerId, curriculumId, lessonRevision, {
        kind: "unit",
        unitId,
      }).pipe(Effect.map((drafts) => drafts[0])),
    approvedUnitsForCurriculum: (ownerId: string, curriculumId: string) =>
      approvedForCurriculum(ownerId, curriculumId, undefined, { kind: "unit" }),
    // Preview is explicitly unapproved; rejected or stale approved material is withheld.
    view: (ownerId: string, runId: string) =>
      Effect.gen(function* () {
        const record = yield* attempt("draft.view", () =>
          repo.find(ownerId, runId),
        );
        const draft = record?.result.draft;
        if (!record || !draft) return null;
        const preview = lessonPublicView(record.result);
        if (!preview) return null;
        const review = yield* attempt("draft.view.review", () =>
          repo.findReview(ownerId, runId, draft.revision),
        );
        if (!review) {
          const stale = yield* revalidate(ownerId, draft);
          return stale ? null : preview;
        }
        if (review.disposition === "rejected") return null;
        const stale = yield* revalidate(ownerId, draft, review.material);
        if (stale) return null;
        return LessonPublicView.parse({
          ...preview,
          status: "approved-rich-candidate",
        });
      }),
    review: (ownerId: string, raw: InstructionalReviewRequest) =>
      Effect.gen(function* () {
        const request = InstructionalReviewRequest.parse(raw);
        const record = yield* attempt("draft.review.read", () =>
          repo.find(ownerId, request.runId),
        );
        if (!record)
          return yield* Effect.fail(missing("Instructional draft not found."));
        const draft = record.result.draft;
        if (!draft || draft.revision !== request.expectedRevision)
          return yield* Effect.fail(
            conflict("Draft review revision changed or no exact draft exists."),
          );
        const material =
          request.decision === "approve" ? request.material : undefined;
        const disposition =
          request.decision === "reject"
            ? "rejected"
            : material
              ? "linked-approved-material"
              : "approved-rich-candidate";
        const prior = yield* attempt("draft.review.existing", () =>
          repo.findReview(ownerId, request.runId, request.expectedRevision),
        );
        if (
          prior &&
          (prior.disposition !== disposition || !same(prior.material, material))
        )
          return yield* Effect.fail(
            conflict(
              "A different owner decision already exists for this exact draft.",
            ),
          );
        if (request.decision === "approve") {
          if (!lessonPublicView(record.result))
            return yield* Effect.fail(
              invalid(
                "Blocked or unreviewed drafts cannot receive an approval.",
              ),
            );
          const error = yield* revalidate(ownerId, draft, material);
          if (error) return yield* Effect.fail(invalid(error));
        }
        if (prior) return prior;
        const reviewedAt = yield* now;
        const receipt: InstructionalOwnerReview = {
          ownerId,
          runId: request.runId,
          revision: request.expectedRevision,
          reviewedAt,
          disposition,
          ...(material ? { material } : {}),
        };
        // No legacy material or question is registered here. This additive receipt
        // pins the exact candidate richer lesson. Revalidate source and scope on each read.
        return yield* attempt("draft.review.save", () =>
          repo.transaction(async (tx) => {
            const current = await tx.find(ownerId, request.runId);
            if (!current || !same(current.result, record.result))
              throw conflict("Draft changed during review.");
            const existing = await tx.findReview(
              ownerId,
              request.runId,
              request.expectedRevision,
            );
            if (existing) {
              if (
                existing.disposition !== disposition ||
                !same(existing.material, material)
              )
                throw conflict("Concurrent owner review changed.");
              return existing;
            }
            await tx.saveReview(receipt);
            return receipt;
          }),
        );
      }),
  };
});
export class InstructionalDrafts extends Context.Tag(
  "@baymax/InstructionalDrafts",
)<InstructionalDrafts, Effect.Effect.Success<typeof make>>() {
  static readonly layer = Layer.effect(this, make);
}
