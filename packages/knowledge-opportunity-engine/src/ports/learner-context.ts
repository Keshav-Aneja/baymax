import { Context, type Effect } from "effect";
import type { LearnerContext } from "@baymax/contracts/user-preference-engine";
import type { OpportunityError } from "../shared/errors.ts";
export interface LearnerContextReader {
  read(userId: string): Effect.Effect<LearnerContext, OpportunityError>;
}
export class LearnerReader extends Context.Tag("@baymax/LearnerReader")<
  LearnerReader,
  LearnerContextReader
>() {}
