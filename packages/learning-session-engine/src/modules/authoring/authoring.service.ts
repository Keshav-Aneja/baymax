import { Context, Data, Effect, Layer, type Either } from "effect";
import {
  LessonAuthoringInput,
  LessonAuthoringResult,
  LessonDayUnitAuthoringInput,
  LessonDayUnitAuthoringResult,
  LessonFinding,
  type LessonDraftContent,
  type LessonDraft,
  type LessonCritique,
  type LessonReview,
  type LessonTechnicalCritique,
  type LessonTechnicalReview,
} from "@baymax/contracts/learning-sessions/lesson-draft";
import {
  bindDraft,
  bindReview,
  inspectDraft,
  canonicalizeMechanismSources,
} from "./authoring.policy.ts";
import { key } from "../../shared/identity.policy.ts";
import {
  bindTechnicalReview,
  technicalFindings,
} from "./technical-review.policy.ts";
export {
  bindTechnicalReview,
  technicalCoverageKeys,
} from "./technical-review.policy.ts";
import {
  lessonRepairScope,
  mergeLessonRepair,
  type LessonRepairScope,
} from "./repair.policy.ts";
export { lessonPublicView } from "./authoring.policy.ts";
export {
  computedMatrixResult,
  matrixReferenceArtifact,
} from "./matrix.policy.ts";

export class InstructionalModelError extends Data.TaggedError(
  "InstructionalModelError",
)<{
  readonly kind: "invalid-output" | "unavailable";
  readonly diagnostic?: string;
  readonly formatCalls?: number;
}> {}

export interface LessonRevisionRequest {
  readonly previous: LessonDraftContent | null;
  readonly findings: readonly LessonFinding[];
  readonly scope: LessonRepairScope;
}
export class InstructionalModel extends Context.Tag(
  "@baymax/InstructionalModel",
)<
  InstructionalModel,
  {
    readonly draft: (
      input: LessonAuthoringInput,
      revision?: LessonRevisionRequest,
    ) => Effect.Effect<
      { content: LessonDraftContent; formatCalls: number },
      InstructionalModelError
    >;
    readonly critique: (
      input: LessonAuthoringInput,
      draft: LessonDraftContent,
    ) => Effect.Effect<LessonCritique, InstructionalModelError>;
    readonly technicalCritique?: (
      input: LessonAuthoringInput,
      draft: LessonDraftContent,
    ) => Effect.Effect<LessonTechnicalCritique, InstructionalModelError>;
  }
>() {}

function modelFinding(
  stage: "author" | "critic" | "technical verifier",
  kind: InstructionalModelError["kind"],
  diagnostic?: string,
): LessonFinding {
  return {
    severity: "blocker",
    kind: "format",
    criterionId: null,
    blockId: null,
    reason: `Instructional ${stage} returned ${kind === "invalid-output" ? "an invalid structured response" : "no usable response"}.${diagnostic ? " Field validation: " + diagnostic.slice(0, 750) : ""}`,
    repair:
      kind === "invalid-output"
        ? "Use the exact requested JSON shape and evidence identifiers."
        : "Retry when the authorized provider is reachable.",
  };
}

const makeAuthoring = Effect.gen(function* () {
  const model = yield* InstructionalModel;
  const authorLesson = (
    raw: LessonAuthoringInput,
    priorResult?: LessonAuthoringResult,
    additionalReview?: readonly LessonFinding[],
  ) =>
    Effect.gen(function* () {
      const input = LessonAuthoringInput.parse(raw);
      const revisions: LessonDraft[] = [];
      const reviews: LessonReview[] = [];
      const technicalReviews: LessonTechnicalReview[] = [];
      const technicalPolicy = "lesson-technical-v1" as const;
      let formatCalls = 0;
      // Only an internal, same-session previous result may supply a repair.
      // The next bounded run may use a refreshed authorized evidence packet.
      const prior = priorResult && LessonAuthoringResult.parse(priorResult);
      const priorDraft = prior?.draft;
      const sameSession =
        priorDraft !== null &&
        priorDraft !== undefined &&
        key("study-day", priorDraft.session) ===
          key("study-day", input.session);
      let previous: LessonDraftContent | null =
        sameSession && priorDraft
          ? {
              promise: priorDraft.promise,
              blocks: priorDraft.blocks,
              check: priorDraft.check,
            }
          : null;
      let findings: LessonFinding[] =
        sameSession && prior
          ? [
              ...prior.findings,
              ...LessonFinding.array()
                .max(20)
                .parse(additionalReview ?? []),
            ].slice(-40)
          : [];
      const continuation = previous !== null && findings.length > 0;
      let scope = lessonRepairScope(previous, findings);
      for (let attempt = 1; attempt <= 2; attempt++) {
        const generated: Either.Either<
          { content: LessonDraftContent; formatCalls: number },
          InstructionalModelError
        > = yield* Effect.either(
          model.draft(
            input,
            attempt === 1 && !continuation
              ? undefined
              : { previous, findings, scope },
          ),
        );
        if (generated._tag === "Left") {
          formatCalls += generated.left.formatCalls ?? 0;
          findings = [
            ...findings,
            modelFinding(
              "author",
              generated.left.kind,
              generated.left.diagnostic,
            ),
          ].slice(-40);
          // Unavailable provider isn't fixed by prompting the author again.
          if (generated.left.kind === "unavailable" || attempt === 2)
            return LessonAuthoringResult.parse({
              status: "blocked",
              draft: revisions.at(-1) ?? null,
              revisions,
              reviews,
              technicalPolicy,
              technicalReviews,
              findings,
              attempts: attempt,
              formatCalls,
            });
          continue;
        }
        formatCalls += generated.right.formatCalls;
        const merged = mergeLessonRepair(
          previous,
          canonicalizeMechanismSources(input, generated.right.content),
          scope,
        );
        if ("error" in merged) {
          findings = [
            ...findings,
            {
              severity: "blocker",
              kind: "format",
              criterionId: null,
              blockId: null,
              reason: merged.error,
              repair:
                "Retain exact previous identifiers, scope, minutes and criterion bindings; request explicit broader review if needed.",
            } satisfies LessonFinding,
          ].slice(-40);
          if (attempt === 2)
            return LessonAuthoringResult.parse({
              status: "blocked",
              draft: revisions.at(-1) ?? null,
              revisions,
              reviews,
              technicalPolicy,
              technicalReviews,
              findings,
              attempts: attempt,
              formatCalls,
            });
          continue; // preserve the same scope despite malformed repair
        }
        const content: LessonDraftContent = merged.content;
        previous = content;
        const draft = bindDraft(input, content);
        revisions.push(draft);
        findings = inspectDraft(draft);
        // Both independent reviewers inspect the same immutable candidate
        // in parallel, without seeing the other's verdict or findings.
        const [pedagogic, technical] = yield* Effect.all(
          [
            Effect.either(model.critique(input, content)),
            Effect.either(
              model.technicalCritique
                ? model.technicalCritique(input, content)
                : Effect.fail(
                    new InstructionalModelError({ kind: "unavailable" }),
                  ),
            ),
          ],
          { concurrency: 2 },
        );
        const hasStructuralDefect = findings.length > 0;
        const pedagogicReview =
          pedagogic._tag === "Right"
            ? bindReview(draft, pedagogic.right)
            : undefined;
        const technicalReview =
          technical._tag === "Right"
            ? bindTechnicalReview(draft, technical.right)
            : undefined;
        if (pedagogicReview) {
          reviews.push(pedagogicReview);
          findings.push(...pedagogicReview.findings);
        } else if (pedagogic._tag === "Left")
          findings.push(
            modelFinding(
              "critic",
              pedagogic.left.kind,
              pedagogic.left.diagnostic,
            ),
          );
        if (technicalReview) {
          technicalReviews.push(technicalReview);
          findings.push(...technicalFindings(technicalReview));
        } else if (technical._tag === "Left")
          findings.push(
            modelFinding(
              "technical verifier",
              technical.left.kind,
              technical.left.diagnostic,
            ),
          );
        findings = findings
          .sort(
            (a, b) =>
              (a.severity === "blocker" ? 0 : a.severity === "major" ? 1 : 2) -
              (b.severity === "blocker" ? 0 : b.severity === "major" ? 1 : 2),
          )
          .slice(0, 40);
        if (pedagogicReview && technicalReview)
          scope = lessonRepairScope(previous, findings);
        if (
          !hasStructuralDefect &&
          pedagogicReview?.verdict === "pass" &&
          technicalReview?.verdict === "pass"
        ) {
          return LessonAuthoringResult.parse({
            status: "eligible-for-owner-review",
            draft,
            revisions,
            reviews,
            technicalPolicy,
            technicalReviews,
            findings,
            attempts: attempt,
            formatCalls,
          });
        }
        if (
          (pedagogic._tag === "Left" &&
            pedagogic.left.kind === "unavailable") ||
          (technical._tag === "Left" && technical.left.kind === "unavailable")
        )
          return LessonAuthoringResult.parse({
            status: "blocked",
            draft,
            revisions,
            reviews,
            technicalPolicy,
            technicalReviews,
            findings,
            attempts: attempt,
            formatCalls,
          });
        if (attempt === 2)
          return LessonAuthoringResult.parse({
            status: "blocked",
            draft,
            revisions,
            reviews,
            technicalPolicy,
            technicalReviews,
            findings,
            attempts: attempt,
            formatCalls,
          });
      }
      return LessonAuthoringResult.parse({
        status: "blocked",
        draft: null,
        revisions,
        reviews,
        technicalPolicy,
        technicalReviews,
        findings,
        attempts: 2,
        formatCalls,
      });
    }).pipe(Effect.withSpan("learning.author-lesson"));
  return {
    authorLesson,
    // Unit plans are created and confirmed by curriculum authority. This
    // bounded orchestration never confirms a plan or approves its artifacts.
    authorDayUnits: (raw: LessonDayUnitAuthoringInput) =>
      Effect.gen(function* () {
        const { day, units } = LessonDayUnitAuthoringInput.parse(raw);
        const results = yield* Effect.forEach(
          units,
          (unit) =>
            Effect.map(authorLesson(unit), (result) => ({
              binding: unit.session,
              result,
            })),
          { concurrency: 3 },
        );
        return LessonDayUnitAuthoringResult.parse({
          status: results.every(
            ({ result }) => result.status === "eligible-for-owner-review",
          )
            ? "unit-set-eligible-for-owner-review"
            : "blocked",
          day,
          units: results,
        });
      }).pipe(Effect.withSpan("learning.author-day-units")),
  };
});

export class InstructionalAuthoring extends Context.Tag(
  "@baymax/InstructionalAuthoring",
)<InstructionalAuthoring, Effect.Effect.Success<typeof makeAuthoring>>() {
  static readonly layer = Layer.effect(this, makeAuthoring);
}
export const instructionalAuthoringLayer = InstructionalAuthoring.layer;
