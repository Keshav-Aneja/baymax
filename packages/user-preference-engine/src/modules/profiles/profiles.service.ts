import { Context, Effect, Layer } from "effect";
import { Repository } from "../../ports/repository.ts";
import { compactContext } from "../consolidation/consolidation.policy.ts";
import { buildContext } from "./context.builder.ts";
import { withTime } from "../../shared/operation.ts";
const makeProfiles = Effect.gen(function* () {
  const repository = yield* Repository;
  return {
    get: (userId: string, version?: number) =>
      withTime("profiles.get", (at) => repository.profile(userId, at, version)),
    versions: (userId: string) =>
      withTime("profiles.versions", (at) => repository.versions(userId, at)),
    context: (userId: string, version?: number) =>
      withTime("context.build", (at) =>
        buildContext(repository, userId, at, version),
      ),
    compact: (userId: string, limit: number, version?: number) =>
      withTime("context.compact", async (at) =>
        compactContext(
          await buildContext(repository, userId, at, version),
          limit,
        ),
      ),
  };
});
export class Profiles extends Context.Tag("@baymax/Profiles")<
  Profiles,
  Effect.Effect.Success<typeof makeProfiles>
>() {
  static readonly layer = Layer.effect(this, makeProfiles);
}
