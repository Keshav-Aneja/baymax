import { Context, type Effect } from "effect";
import type { ResearchError } from "../shared/errors.ts";
import type { ResearchInput } from "../modules/ranking/ranking.policy.ts";
export type { ResearchInput };
export class ResearchInputs extends Context.Tag("@baymax/ResearchInputs")<
  ResearchInputs,
  {
    read(userId: string): Effect.Effect<ResearchInput, ResearchError>;
  }
>() {}
