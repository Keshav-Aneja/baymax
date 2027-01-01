import type { Proposal } from "@baymax/contracts";
import type { IntelligenceError } from "../errors.ts";
import { Context, Effect, Layer } from "effect";
import { Repository } from "../ports.ts";
import {
  RuleInterpreter,
  type PreferenceInterpreter,
} from "../domain/preferences.ts";
import { TopicResolver } from "./topic-resolver.ts";
import { Profiles } from "./profiles-service.ts";
import { DomainError } from "../errors.ts";
import { attempt } from "./operation.ts";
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
            const interpreter = useModel ? model : rules;
            if (!interpreter)
              return yield* Effect.fail(
                new DomainError({
                  kind: "InvalidInput",
                  message: "No preference model is configured",
                }),
              );
            const parsed = yield* Effect.tryPromise({
              try: (signal) => interpreter.interpret(input, signal),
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
            return {
              ...resolved,
              input,
              baseVersion: profile.version,
              interpreter: useModel ? ("model" as const) : ("rules" as const),
            };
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
