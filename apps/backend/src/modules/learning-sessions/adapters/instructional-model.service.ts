import { Effect, Layer } from "effect";
import { z } from "zod";
import { AgentClient, type AgentClientError } from "@baymax/clients/agent";
import { LessonDraftContent } from "@baymax/contracts/learning-sessions/lesson-draft";
import { LessonCritiqueResponse } from "./instructional-model.validators.ts";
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
// Inject the shared configured provider. JSON from the LLM is untrusted; the
// feature-specific validator parses it before it can reach the domain service.
export const instructionalModelLayer = Layer.effect(
  InstructionalModel,
  Effect.map(AgentClient, (client) => ({
    draft: (input, revision) =>
      client
        .generateStructured({
          messages: authorMessages(input, revision),
          schema: z.unknown(),
          maxOutputTokens: 6500,
        })
        .pipe(
          Effect.mapError(modelError),
          Effect.flatMap((raw) => validate(raw, LessonDraftContent)),
        ),
    critique: (input, draft) =>
      client
        .generateStructured({
          messages: criticMessages(input, draft),
          schema: z.unknown(),
          maxOutputTokens: 3000,
        })
        .pipe(
          Effect.mapError(modelError),
          Effect.flatMap((raw) => validate(raw, LessonCritiqueResponse)),
        ),
  })),
);
