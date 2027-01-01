import { Context, Effect, Layer } from "effect";
import type { ReviewedTeachingMaterial } from "@baymax/contracts/research-curation";
import type { ResearchError } from "../shared/errors.ts";
/** Provider returns only approved immutable material in the exact owner/run
 * scope. Availability is checked independently again at handoff. */
export class TeachingMaterials extends Context.Tag("@baymax/TeachingMaterials")<
  TeachingMaterials,
  {
    read(
      ownerId: string,
      runId: string,
      planVersion: string,
    ): Effect.Effect<readonly ReviewedTeachingMaterial[], ResearchError>;
  }
>() {}
export const noTeachingMaterials = Layer.succeed(TeachingMaterials, {
  read: () => Effect.succeed([]),
});
