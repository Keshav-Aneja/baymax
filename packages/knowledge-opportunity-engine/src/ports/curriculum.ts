import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import type {
  CurriculumRequest,
  StructuredCurriculumProposal,
  CurriculumDraft,
  CurriculumRevision,
  CurriculumConfirmation,
  CurriculumDayBinding,
  CurriculumOutline,
  CurriculumReview,
  SubjectExpertSuggestion,
} from "@baymax/contracts/knowledge-opportunities/curriculum";
import { Context, Layer, Effect } from "effect";
import { OpportunityError } from "../shared/errors.ts";

export interface CurriculumProposerService {
  propose(
    request: CurriculumRequest,
    preparation: readonly string[],
    feedback?: string,
    previousOutline?: CurriculumOutline,
    expert?: SubjectExpertSuggestion,
  ): Effect.Effect<StructuredCurriculumProposal, OpportunityError>;
  review(
    request: CurriculumRequest,
    preparation: readonly string[],
    outline: CurriculumOutline,
  ): Effect.Effect<CurriculumReview, OpportunityError>;
}
export class CurriculumProposer extends Context.Tag(
  "@baymax/CurriculumProposer",
)<CurriculumProposer, CurriculumProposerService>() {}
export const noCurriculumProposer = Layer.succeed(CurriculumProposer, {
  review: () =>
    Effect.fail(
      new OpportunityError({
        kind: "AcquisitionFailed",
        message: "Curriculum review requires a configured model",
      }),
    ),
  propose: () =>
    Effect.fail(
      new OpportunityError({
        kind: "AcquisitionFailed",
        message: "Curriculum planning requires a configured model",
      }),
    ),
});
export interface SubjectExpertService {
  suggest(
    request: CurriculumRequest,
    preparation: readonly string[],
  ): Effect.Effect<SubjectExpertSuggestion, OpportunityError>;
}
export class SubjectExpert extends Context.Tag("@baymax/SubjectExpert")<
  SubjectExpert,
  SubjectExpertService
>() {}
export const noSubjectExpert = Layer.succeed(SubjectExpert, {
  suggest: () =>
    Effect.fail(
      new OpportunityError({
        kind: "AcquisitionFailed",
        message: "Subject expert requires a configured model",
      }),
    ),
});

export interface CurriculumRepository {
  saveCurriculumDraft(userId: string, draft: CurriculumDraft): Promise<void>;
  curriculumDraft(
    userId: string,
    draftId: string,
  ): Promise<CurriculumDraft | undefined>;
  curriculumRevision(
    userId: string,
    id: string,
    revision?: number,
  ): Promise<CurriculumRevision | undefined>;
  curriculumList(userId: string): Promise<CurriculumRevision[]>;
  curriculumConfirmation(
    userId: string,
    key: string,
  ): Promise<
    | {
        input: CurriculumConfirmation;
        revision: CurriculumRevision;
      }
    | undefined
  >;
  saveCurriculumRevision(
    userId: string,
    revision: CurriculumRevision,
    input: CurriculumConfirmation,
  ): Promise<void>;
  curriculumDayBinding(
    userId: string,
    curriculumId: string,
    revision: number,
    ordinal: number,
  ): Promise<CurriculumDayBinding | undefined>;
  saveCurriculumDayBinding(
    userId: string,
    curriculumId: string,
    revision: number,
    binding: CurriculumDayBinding,
  ): Promise<void>;
  assertCurriculumProfile(
    userId: string,
    profileVersion: LearnerContext["profile"]["version"],
  ): Promise<void>;
}
