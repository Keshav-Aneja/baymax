import { planningEnvironment } from "./curriculum-environment.mappers.ts";
import { Effect, Layer } from "effect";
import { z } from "zod";
import { AgentClient } from "@baymax/clients/agent";
import { SubjectExpertSuggestion } from "@baymax/contracts/knowledge-opportunities/curriculum";
import { SubjectExpert } from "@baymax/knowledge-opportunity-engine/curriculum";
import { OpportunityError } from "@baymax/knowledge-opportunity-engine/errors";
import { subjectExpertPrompt } from "./subject-expert.prompt.ts";

const unavailable = (message: string) =>
  new OpportunityError({ kind: "AcquisitionFailed", message });

export const subjectExpertLayer = Layer.effect(
  SubjectExpert,
  Effect.map(AgentClient, (client) => ({
    suggest: (request, preparation) =>
      Effect.gen(function* () {
        let schemaCorrection: string | undefined;
        const boundedSuggestion = SubjectExpertSuggestion.superRefine(
          (advice, ctx) => {
            if (
              request.weeks <= 2 &&
              advice.concepts.filter((c) => c.horizon === "current-window")
                .length > 5
            )
              ctx.addIssue({
                code: "custom",
                message:
                  "A short learning window may recommend at most five current-window foundational concepts; defer the rest",
              });
          },
        );
        for (let attempt = 0; attempt < 2; attempt += 1) {
          const result = yield* Effect.either(
            client.generateStructured({
              messages: [
                { role: "system", content: subjectExpertPrompt },
                {
                  role: "user",
                  content: JSON.stringify({
                    goal: request.goal,
                    projectPreference: request.projectPreference,
                    ownerSelectedLearningEnvironment: planningEnvironment(
                      request.learningEnvironment,
                    ),
                    weeks: request.weeks,
                    studyDays: request.studyDays,
                    minutesPerDay: request.minutesPerDay,
                    totalMinutes:
                      request.weeks * request.studyDays * request.minutesPerDay,
                    demonstratedRelevantPreparation: preparation,
                    schemaCorrection,
                  }),
                },
              ],
              schema: z.unknown(),
              maxOutputTokens: 4200,
            }),
          );
          if (result._tag === "Left") {
            if (result.left.kind === "invalid-output" && attempt === 0) {
              schemaCorrection =
                "Return a complete valid JSON object, no markdown.";
              continue;
            }
            return yield* Effect.fail(
              unavailable("Subject-expert model is unavailable"),
            );
          }
          const parsed = boundedSuggestion.safeParse(result.right);
          if (parsed.success) return parsed.data;
          schemaCorrection =
            parsed.error.issues
              .slice(0, 10)
              .map(
                (issue) =>
                  issue.path.map(String).join(".") +
                  ": " +
                  (issue.code === "custom" ? issue.message : issue.code),
              )
              .join("; ") + ". Return only the required valid advisory object.";
        }
        return yield* Effect.fail(
          unavailable(
            "Subject expert returned invalid concept advice after correction",
          ),
        );
      }),
  })),
);
