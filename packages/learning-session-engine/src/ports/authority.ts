import type {
  Evidence,
  LearnerContext,
} from "@baymax/contracts/user-preference-engine";
import type { LessonHandoff } from "@baymax/contracts/research-curation";
import type { Material } from "@baymax/contracts/learning-sessions";
import type {
  MaterialInspection,
  ValidatedUnit,
} from "../shared/unit.policy.ts";
export type {
  MaterialInspection,
  ValidatedUnit,
  ReviewedMaterialView,
  SupportCheck,
} from "../shared/unit.policy.ts";
import { Context, type Effect } from "effect";
import type { LearningSessionError } from "../shared/errors.ts";

export class MaterialAuthority extends Context.Tag("@baymax/MaterialAuthority")<
  MaterialAuthority,
  {
    context(
      ownerId: string,
    ): Effect.Effect<LearnerContext, LearningSessionError>;
    inspect(
      ownerId: string,
      material: Material,
    ): Effect.Effect<MaterialInspection, LearningSessionError>;
    assessmentEvidence(
      ownerId: string,
      eventId: string,
    ): Effect.Effect<Evidence | undefined, LearningSessionError>;
  }
>() {}
export class SessionAuthority extends Context.Tag("@baymax/SessionAuthority")<
  SessionAuthority,
  {
    available(
      ownerId: string,
    ): Effect.Effect<
      { units: ValidatedUnit[]; blocked: LessonHandoff[] },
      LearningSessionError
    >;
    validate(
      ownerId: string,
      runId: string,
      unitId: string,
    ): Effect.Effect<ValidatedUnit | undefined, LearningSessionError>;
  }
>() {}

export class LearningSessionMode extends Context.Tag(
  "@baymax/LearningSessionMode",
)<LearningSessionMode, boolean>() {}
