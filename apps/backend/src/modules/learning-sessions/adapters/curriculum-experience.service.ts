import { Effect, Layer } from "effect";
import { Curricula } from "@baymax/knowledge-opportunity-engine/curriculum-service";
import { prepareSessionResearch } from "@baymax/knowledge-opportunity-engine/session-research";
import { Discovery } from "@baymax/knowledge-opportunity-engine/services";
import { LearnerReader } from "@baymax/knowledge-opportunity-engine/learner-context";
import { InstructionalAuthoring } from "@baymax/learning-session-engine/authoring";
import {
  InstructionalDrafts,
  InstructionalDraftAuthority,
} from "@baymax/learning-session-engine/drafts";
import { LearningSessionError } from "@baymax/learning-session-engine/errors";
import {
  LessonPublicView,
  LessonEvidence as LessonEvidenceSchema,
  type LessonDraft,
  type LessonAuthoringInput,
} from "@baymax/contracts/learning-sessions/lesson-draft";
import type {
  CurriculumDayRequest,
  CurriculumLessonApproval,
} from "../http/curriculum-experience.validators.ts";
import {
  authoringInput,
  packetEvidence,
  sessionResearchRequest,
  versionKey,
} from "./curriculum-experience.mappers.ts";

type LessonEvidence = LessonAuthoringInput["evidence"][number];

const conflict = (message: string) =>
  new LearningSessionError({ kind: "Conflict", message });
const invalid = (message: string) =>
  new LearningSessionError({ kind: "InvalidInput", message });

export function dayContext(
  owner: string,
  id: string,
  expectedRevision: number,
  ordinal: number,
) {
  return Effect.gen(function* () {
    const curricula = yield* Curricula;
    const revision = yield* curricula.read(owner, id);
    if (revision.revision !== expectedRevision)
      return yield* Effect.fail(
        conflict("Curriculum revision changed; reload first."),
      );
    const day = revision.draft.studyDays.find((d) => d.ordinal === ordinal);
    if (!day) return yield* Effect.fail(invalid("Unknown study day."));
    const binding = yield* curricula.bindDay(
      owner,
      id,
      expectedRevision,
      ordinal,
    );
    return { revision, day, objective: binding.objective };
  });
}

export function prepareCurriculumDay(
  owner: string,
  id: string,
  input: CurriculumDayRequest,
) {
  return Effect.gen(function* () {
    const context = yield* dayContext(
      owner,
      id,
      input.expectedRevision,
      input.ordinal,
    );
    const request = sessionResearchRequest(
      context.revision,
      context.day,
      context.objective,
      true,
    );
    const packet = yield* prepareSessionResearch(owner, request);
    return { request, packet };
  });
}

/** Only verified current owner-authorized source text enters external model context.
 * Public document acquisition and pinned licensed GitHub documents have explicit
 * provenance. Owner-private manually entered notes stay local by default. */
function admissibleEvidence(owner: string, candidates: LessonEvidence[]) {
  return Effect.gen(function* () {
    const reader = yield* LearnerReader,
      discovery = yield* Discovery;
    const context = yield* reader.read(owner);
    const result: LessonEvidence[] = [];
    for (const entry of candidates) {
      if (
        entry.documentId === undefined ||
        typeof entry.version !== "number" ||
        entry.start === undefined ||
        entry.end === undefined
      )
        continue;
      const hit = yield* discovery.knownDocument(
        owner,
        context,
        entry.documentId,
        entry.version,
      );
      if (!hit) continue;
      const doc = hit.document;
      // Pinned public GitHub source imports and acquired public-document
      // versions are admissible; raw owner-private user content is not.
      const githubPinned =
        /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/blob\/[0-9a-f]{40}\//.test(
          doc.content.canonicalUrl,
        );
      const externalPublic =
        doc.content.access === "public" ||
        doc.content.extraction !== undefined ||
        githubPinned;
      if (
        !externalPublic ||
        doc.content.access === "restricted" ||
        doc.contentHash !== entry.contentHash ||
        doc.content.description?.slice(entry.start, entry.end) !== entry.excerpt
      )
        continue;
      const checked = LessonEvidenceSchema.safeParse(entry);
      if (checked.success) result.push(checked.data);
    }
    return result;
  });
}

export type CurriculumLessonOutcome =
  | { kind: "preview"; runId: string; lesson: LessonPublicView }
  | { kind: "blocked"; runId?: string; reason: string };
export function draftCurriculumDay(
  owner: string,
  id: string,
  input: CurriculumDayRequest,
) {
  return Effect.gen(function* () {
    const context = yield* dayContext(
      owner,
      id,
      input.expectedRevision,
      input.ordinal,
    );
    const request = sessionResearchRequest(
      context.revision,
      context.day,
      context.objective,
      false,
    );
    const packet = yield* prepareSessionResearch(owner, request);
    const evidence = yield* admissibleEvidence(owner, packetEvidence(packet));
    if (!evidence.length)
      return {
        kind: "blocked",
        reason:
          "No current authorized source passage supports this study day. Prepare research or import a permitted source first.",
      } satisfies CurriculumLessonOutcome;
    const author = yield* InstructionalAuthoring,
      drafts = yield* InstructionalDrafts;
    const authorInput = authoringInput(
      context.revision,
      context.day,
      context.objective,
      evidence,
    );
    const runId = versionKey("instructional-run", [
      owner,
      id,
      input.expectedRevision,
      input.ordinal,
      authorInput,
      "curriculum-experience-v2",
      input.priorRunId ?? null,
      input.requestKey ?? null,
      input.reviewFindings ?? null,
    ]);
    const prior = yield* drafts.get(owner, runId);
    if (!prior) {
      const previous = input.priorRunId
        ? yield* drafts.get(owner, input.priorRunId)
        : undefined;
      if (
        input.priorRunId &&
        (!previous ||
          (previous.result.status !== "blocked" &&
            !input.reviewFindings?.length) ||
          previous.result.draft?.session.objectiveRevision !==
            context.objective.planVersion ||
          previous.result.draft.session.curriculumId !== id ||
          previous.result.draft.session.ordinal !== input.ordinal)
      )
        return yield* Effect.fail(
          conflict(
            "Repair must refer to a blocked or explicitly critiqued draft for this exact study day.",
          ),
        );
      const result = yield* author.authorLesson(
        authorInput,
        previous?.result,
        input.reviewFindings,
      );
      // Never serve a model draft before preserving its exact review history.
      yield* drafts.archive(owner, runId, result);
    }
    const lesson = yield* drafts.view(owner, runId);
    return lesson
      ? ({ kind: "preview", runId, lesson } satisfies CurriculumLessonOutcome)
      : ({
          kind: "blocked",
          runId,
          reason:
            "Instructional review did not pass or exact source scope changed. Inspect source gaps and regenerate after repair.",
        } satisfies CurriculumLessonOutcome);
  });
}

export function reviewCurriculumDay(
  owner: string,
  id: string,
  ordinal: number,
  input: CurriculumLessonApproval,
) {
  return Effect.gen(function* () {
    const context = yield* dayContext(
      owner,
      id,
      input.expectedRevision,
      ordinal,
    );
    const drafts = yield* InstructionalDrafts;
    const stored = yield* drafts.get(owner, input.runId);
    const draft = stored?.result.draft;
    if (
      !draft ||
      draft.session.curriculumId !== id ||
      draft.session.curriculumRevision !== String(context.revision.revision) ||
      draft.session.objectiveId !== context.objective.objectiveId ||
      draft.session.objectiveRevision !== context.objective.planVersion ||
      draft.session.ordinal !== ordinal
    )
      return yield* Effect.fail(
        conflict("Lesson does not belong to this exact curriculum day."),
      );
    yield* drafts.review(owner, {
      runId: input.runId,
      expectedRevision: input.draftRevision,
      decision: "approve",
    });
    const view = yield* drafts.view(owner, input.runId);
    if (!view)
      return yield* Effect.fail(
        conflict("Approved lesson no longer has current source evidence."),
      );
    return view;
  });
}

export function readCurriculumDayDraft(
  owner: string,
  id: string,
  ordinal: number,
  runId?: string,
) {
  return Effect.gen(function* () {
    const drafts = yield* InstructionalDrafts;
    if (runId === undefined) {
      const approved = (yield* drafts.approvedForCurriculum(owner, id)).find(
        (lesson) => lesson.session.ordinal === ordinal,
      );
      if (!approved)
        return yield* Effect.fail(
          new LearningSessionError({
            kind: "NotFound",
            message: "No current approved lesson for this study day.",
          }),
        );
      return LessonPublicView.parse({
        revision: approved.revision,
        session: approved.session,
        promise: approved.promise,
        blocks: approved.blocks,
        check: {
          prompt: approved.check.prompt,
          criterionIds: approved.check.criterionIds,
          minutes: approved.check.minutes,
        },
        sources: approved.evidence.map(({ id, title, url, kind }) => ({
          id,
          title,
          url,
          kind,
        })),
        status: "approved-rich-candidate",
      });
    }
    const stored = yield* drafts.get(owner, runId);
    const draft = stored?.result.draft;
    if (
      !draft ||
      draft.session.curriculumId !== id ||
      draft.session.ordinal !== ordinal
    )
      return yield* Effect.fail(
        conflict("Lesson not found for this curriculum day."),
      );
    const view = yield* drafts.view(owner, runId);
    if (!view)
      return yield* Effect.fail(conflict("Lesson is blocked or stale."));
    return view;
  });
}

// The teaching engine's approval is separate from legacy Material registration.
// Revalidate owner, exact current curriculum/ObjectivePlan, evidence content hash,
// version, URL and offsets. An advisory LLM review cannot establish authority.
export const curriculumDraftAuthorityLayer = Layer.effect(
  InstructionalDraftAuthority,
  Effect.gen(function* () {
    const curricula = yield* Curricula,
      reader = yield* LearnerReader,
      discovery = yield* Discovery;
    return {
      revalidate: (owner: string, draft: LessonDraft) =>
        Effect.gen(function* () {
          const ordinal = draft.session.ordinal;
          if (ordinal === undefined) return "Study day is not bound.";
          const revision = yield* curricula.read(
            owner,
            draft.session.curriculumId,
          );
          if (String(revision.revision) !== draft.session.curriculumRevision)
            return "Curriculum revision superseded.";
          const binding = yield* curricula.bindDay(
            owner,
            revision.curriculumId,
            revision.revision,
            ordinal,
          );
          if (
            binding.objective.objectiveId !== draft.session.objectiveId ||
            binding.objective.planVersion !== draft.session.objectiveRevision
          )
            return "Objective revision is not current.";
          const objectiveIds = binding.objective.facets
            .filter((f) => binding.objective.sessionFacetIds.includes(f.id))
            .flatMap((f) => f.criteria.map((c) => c.id));
          if (
            draft.session.criteria.length !== objectiveIds.length ||
            draft.session.criteria.some((c) => !objectiveIds.includes(c.id))
          )
            return "Lesson criteria do not match the bound objective.";
          const context = yield* reader.read(owner);
          for (const evidence of draft.evidence) {
            if (
              evidence.documentId === undefined ||
              typeof evidence.version !== "number" ||
              evidence.start === undefined ||
              evidence.end === undefined
            )
              return "Source passage lacks exact authorized corpus binding.";
            const hit = yield* discovery.knownDocument(
              owner,
              context,
              evidence.documentId,
              evidence.version,
            );
            if (
              !hit ||
              hit.document.contentHash !== evidence.contentHash ||
              hit.document.content.canonicalUrl !== evidence.url ||
              hit.document.content.description?.slice(
                evidence.start,
                evidence.end,
              ) !== evidence.excerpt
            )
              return "Source passage changed or is no longer authorized.";
          }
          return undefined;
        }).pipe(
          Effect.mapError(() =>
            conflict(
              "Could not revalidate exact curriculum or source version.",
            ),
          ),
        ),
    };
  }),
);
