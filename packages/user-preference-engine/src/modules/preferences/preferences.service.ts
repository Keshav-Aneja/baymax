import { toProposal } from "./preferences.mappers.ts";
import type { Proposal } from "@baymax/contracts/user-preference-engine";
import type { IntelligenceError } from "../../shared/errors.ts";
import { Context, Effect, Layer } from "effect";
import { Repository } from "../../ports/repository.ts";
import { RuleInterpreter } from "./preferences.policy.ts";
import type { PreferenceInterpreter } from "../../ports/preference-interpreter.ts";
import { TopicResolver } from "../topics/topic.resolver.ts";
import { Profiles } from "../profiles/profiles.service.ts";
import { DomainError } from "../../shared/errors.ts";
import { attempt } from "../../shared/operation.ts";
export function preferenceLayer(model?: PreferenceInterpreter) {
  return Layer.effect(
    Preferences,
    Effect.gen(function* () {
      const repository = yield* Repository;
      const profiles = yield* Profiles;
      const rules = new RuleInterpreter();
      return {
        modelAvailable: model !== undefined,
        interpret: (userId: string, input: string, useModel: boolean) =>
          Effect.gen(function* () {
            const profile = yield* profiles.get(userId);
            if (useModel && !model)
              return yield* Effect.fail(
                new DomainError({
                  kind: "InvalidInput",
                  message: "No preference model is configured",
                }),
              );
            const parsed = yield* useModel && model
              ? model.interpret(input)
              : Effect.tryPromise({
                  try: () => rules.interpret(input),
                  catch: () =>
                    new DomainError({
                      kind: "InterpretationFailed",
                      message:
                        "Could not interpret preferences. Use a simpler instruction or manual changes.",
                    }),
                });
            const resolved = yield* attempt("preferences.resolve", () =>
              new TopicResolver(repository).resolve(parsed),
            );
            return toProposal(
              resolved,
              input,
              profile.version,
              useModel ? "model" : "rules",
            );
          }).pipe(Effect.withSpan("preferences.interpret")),
      };
    }),
  );
}

export class Preferences extends Context.Tag("@baymax/Preferences")<
  Preferences,
  {
    readonly modelAvailable: boolean;
    readonly interpret: (
      userId: string,
      input: string,
      useModel: boolean,
    ) => Effect.Effect<Proposal, IntelligenceError>;
  }
>() {}
