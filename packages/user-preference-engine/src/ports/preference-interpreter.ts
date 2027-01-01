import type { Effect } from "effect";
import type { Interpretation } from "@baymax/contracts/user-preference-engine";
import type { DomainError } from "../shared/errors.ts";

/** Capability owned by preferences; the application supplies a provider adapter. */
export interface PreferenceInterpreter {
  readonly interpret: (
    input: string,
  ) => Effect.Effect<Interpretation, DomainError>;
}
