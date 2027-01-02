import { Context, Effect, Layer } from "effect";
import { z } from "zod";
import { AgentClient, type AgentClientService } from "@baymax/clients/agent";
import {
  CurriculumReview,
  type CurriculumRequest,
} from "@baymax/contracts/knowledge-opportunities/curriculum";
import {
  CurriculumProposer,
  type CurriculumProposerService,
} from "@baymax/knowledge-opportunity-engine/curriculum";
import { OpportunityError } from "@baymax/knowledge-opportunity-engine/errors";
import {
  curriculumOutlinePrompt,
  curriculumWeekPrompt,
  curriculumReviewPrompt,
} from "./curriculum-proposer.prompt.ts";
import {
  outlineSchema,
  weekSchema,
  groupOutline,
  combineWeek,
} from "./curriculum-proposer.mappers.ts";

function modelInput(
  request: CurriculumRequest,
  preparation: readonly string[],
) {
  return {
    goal: request.goal,
    weeks: request.weeks,
    studyDays: request.studyDays,
    minutesPerDay: request.minutesPerDay,
    weeklyMinutes: request.studyDays * request.minutesPerDay,
    totalMinutes: request.weeks * request.studyDays * request.minutesPerDay,
    projectPreference: request.projectPreference,
    demonstratedRelevantPreparation: preparation,
  };
}
const unavailable = (message: string) =>
  new OpportunityError({ kind: "AcquisitionFailed", message });

/** Optional independent provider/model role; the normal adapter remains single-client compatible. */
export class CurriculumCriticClient extends Context.Tag(
  "@baymax/backend/CurriculumCriticClient",
)<CurriculumCriticClient, AgentClientService>() {}

const createCurriculumProposer = (
  client: AgentClientService,
  criticClient: AgentClientService,
): CurriculumProposerService => {
  function generate<A>(
    prompt: string,
    input: object,
    schema: z.ZodType<A, unknown>,
    maxOutputTokens: number,
    modelClient: AgentClientService = client,
  ) {
    return Effect.gen(function* () {
      let correction: string | undefined;
      let previousInvalidResponse: unknown;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const result = yield* Effect.either(
          modelClient.generateStructured({
            messages: [
              { role: "system", content: prompt },
              {
                role: "user",
                content: JSON.stringify({
                  ...input,
                  ...(correction
                    ? { schemaCorrection: correction, previousInvalidResponse }
                    : {}),
                }),
              },
            ],
            schema: z.unknown(),
            maxOutputTokens,
          }),
        );
        if (result._tag === "Left") {
          if (result.left.kind === "invalid-output" && attempt === 0) {
            correction =
              "Return a complete valid JSON object, no markdown or commentary";
            continue;
          }
          return yield* Effect.fail(
            unavailable(
              "Curriculum model is unavailable or returned invalid JSON",
            ),
          );
        }
        const parsed = schema.safeParse(result.right);
        if (parsed.success) return parsed.data;
        previousInvalidResponse = result.right;
        correction =
          parsed.error.issues
            .slice(0, 12)
            .map(
              (issue) =>
                issue.path.map(String).join(".") +
                ": " +
                issue.message.slice(0, 300),
            )
            .join("; ") +
          ". Repair the specific fields; leave otherwise valid content, IDs, and coverage intact. Return the exact required shape and valid values.";
      }
      return yield* Effect.fail(
        unavailable(
          "Model did not satisfy the curriculum structure after correction",
        ),
      );
    });
  }
  return {
    propose: (request, preparation, feedback, previousOutline, expert) =>
      Effect.gen(function* () {
        const input = modelInput(request, preparation);
        const proposed = yield* generate(
          curriculumOutlinePrompt,
          {
            ...input,
            previousValidationIssue: feedback,
            previousOutline,
            subjectExpertAdvice: expert,
          },
          outlineSchema(request),
          12000,
        );
        if (proposed.kind !== "draft") return proposed;
        const outline = yield* Effect.try({
          try: () => groupOutline(proposed),
          catch: () =>
            unavailable(
              "Model outcome schedule could not be grouped into weeks",
            ),
        });
        const firstWeek = outline.milestones[0];
        if (!firstWeek)
          return yield* Effect.fail(
            unavailable("Model omitted the first study week"),
          );
        const currentExpertIds = new Set(
          expert?.concepts
            .filter((c) => c.horizon === "current-window")
            .map((c) => c.id) ?? [],
        );
        const days = yield* generate(
          curriculumWeekPrompt,
          {
            ...input,
            firstWeek,
            subjectExpertAdvice: expert
              ? {
                  authority: expert.authority,
                  recommendedFocus: expert.recommendedFocus,
                  concepts: expert.concepts.filter(
                    (concept) => concept.horizon === "current-window",
                  ),
                  misconceptions: expert.misconceptions.filter((item) =>
                    currentExpertIds.has(item.conceptId),
                  ),
                  experiments: expert.experiments.filter((item) =>
                    item.conceptIds.every((id) => currentExpertIds.has(id)),
                  ),
                }
              : undefined,
            laterMilestones: outline.milestones
              .slice(1)
              .map((m) => ({ week: m.week, title: m.title })),
            previousValidationIssue: feedback,
            previousWeek: previousOutline?.studyDays,
          },
          weekSchema(request, firstWeek),
          6500,
        );
        return yield* Effect.try({
          try: () => combineWeek(outline, days),
          catch: () =>
            unavailable(
              "Model week could not be bound to the curriculum shape",
            ),
        });
      }),
    review: (request, preparation, outline) =>
      generate(
        curriculumReviewPrompt,
        { ...modelInput(request, preparation), outline },
        CurriculumReview,
        2200,
        criticClient,
      ),
  };
};

export const curriculumProposerLayer = Layer.effect(
  CurriculumProposer,
  Effect.map(AgentClient, (client) => createCurriculumProposer(client, client)),
);

export const curriculumProposerLayerWithCritic = Layer.effect(
  CurriculumProposer,
  Effect.gen(function* () {
    return createCurriculumProposer(
      yield* AgentClient,
      yield* CurriculumCriticClient,
    );
  }),
);
