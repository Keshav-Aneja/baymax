import { Context, Effect, Layer } from "effect";
import { z } from "zod";
import {
  AgentClient,
  type AgentClientService,
  type AgentClientError,
} from "@baymax/clients/agent";
import {
  LessonCritiqueResponse,
  LessonDraftResponse,
} from "./instructional-model.validators.ts";
import {
  InstructionalModel,
  InstructionalModelError,
} from "@baymax/learning-session-engine/authoring";
import {
  authorMessages,
  criticMessages,
} from "./instructional-model.mappers.ts";

function modelError(error: AgentClientError) {
  return new InstructionalModelError({
    kind: error.kind === "invalid-output" ? "invalid-output" : "unavailable",
  });
}
// Model response diagnostics contain only schema paths and issue codes, never
// provider response bodies, source excerpts, raw values, or credentials.
function validate<A>(input: unknown, schema: z.ZodType<A, unknown>) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return Effect.fail(
      new InstructionalModelError({
        kind: "invalid-output",
        diagnostic: parsed.error.issues
          .slice(0, 15)
          .map(
            (issue) =>
              issue.path.map(String).join(".").slice(0, 80) + ": " + issue.code,
          )
          .join("; ")
          .slice(0, 750),
      }),
    );
  }
  return Effect.succeed(parsed.data);
}
function instructionalModel(
  author: AgentClientService,
  critic: AgentClientService,
): Context.Tag.Service<InstructionalModel> {
  return {
    draft: (input, revision) =>
      author
        .generateStructured({
          messages: authorMessages(input, revision),
          schema: z.unknown(),
          maxOutputTokens: 6500,
        })
        .pipe(
          Effect.mapError(modelError),
          Effect.flatMap((raw) => validate(raw, LessonDraftResponse)),
        ),
    critique: (input, draft) =>
      critic
        .generateStructured({
          messages: criticMessages(input, draft),
          schema: z.unknown(),
          maxOutputTokens: 3000,
        })
        .pipe(
          Effect.mapError(modelError),
          Effect.flatMap((raw) => validate(raw, LessonCritiqueResponse)),
        ),
  };
}
// Same-model fallback still uses independent prompt and provider session.
export const instructionalModelLayer = Layer.effect(
  InstructionalModel,
  Effect.map(AgentClient, (client) => instructionalModel(client, client)),
);
// The composition root may supply a distinct configured provider client for
// independent critique. No model SDK, credentials or routing in the core.
export class InstructionalCriticClient extends Context.Tag(
  "@baymax/InstructionalCriticClient",
)<InstructionalCriticClient, AgentClientService>() {}
export const instructionalModelLayerWithCritic = Layer.effect(
  InstructionalModel,
  Effect.gen(function* () {
    const author = yield* AgentClient;
    const critic = yield* InstructionalCriticClient;
    return instructionalModel(author, critic);
  }),
);
