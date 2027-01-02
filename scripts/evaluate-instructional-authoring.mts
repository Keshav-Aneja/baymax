/**
 * Opt-in live instructional experiment. Supply a private JSON packet with genuinely acquired
 * source excerpts and bound session criteria. No fixture/fake model or automatic approval.
 */
import { readFile, writeFile } from "node:fs/promises";
import { Effect, Layer } from "effect";
import { z } from "zod";
import {
  LessonAuthoringInput,
  LessonAuthoringResult,
  LessonDayUnitAuthoringInput,
  LessonFinding,
} from "@baymax/contracts/learning-sessions/lesson-draft";
import {
  InstructionalAuthoring,
  lessonPublicView,
} from "@baymax/learning-session-engine/authoring";
import { AgentClient, agentClientLayer } from "@baymax/clients/agent";
import { httpClientLayer } from "@baymax/clients/http";
import {
  InstructionalCriticClient,
  InstructionalFormatClient,
  InstructionalTechnicalCriticClient,
  instructionalModelLayerWithCriticFormatterAndTechnical,
} from "../apps/backend/src/modules/learning-sessions/adapters/instructional-model.service.ts";

const [packetPath, outputPath, priorReportPath, reviewPath] =
  process.argv.slice(2);
const apiKey = process.env.BAYMAX_MODEL_KEY;
if (!packetPath || !outputPath || !apiKey) {
  throw new Error(
    "Usage: BAYMAX_MODEL_KEY=<secure environment> node --import tsx scripts/evaluate-instructional-authoring.mts <private-input.json> <private-output.json>",
  );
}
const rawInput = JSON.parse(await readFile(packetPath, "utf8"));
const unitInput = LessonDayUnitAuthoringInput.safeParse(rawInput);
const prior = priorReportPath
  ? z
      .object({ mode: z.literal("live-model"), result: LessonAuthoringResult })
      .parse(JSON.parse(await readFile(priorReportPath, "utf8"))).result
  : undefined;
const additionalReview = reviewPath
  ? LessonFinding.array()
      .max(20)
      .parse(JSON.parse(await readFile(reviewPath, "utf8")))
  : undefined;
const authorModel = process.env.BAYMAX_MODEL_NAME ?? "deepseek-v4.1-flash";
const criticModel = process.env.BAYMAX_CRITIC_MODEL_NAME ?? authorModel;
const formatModel = process.env.BAYMAX_FORMAT_MODEL_NAME ?? authorModel;
const technicalModel = process.env.BAYMAX_TECHNICAL_MODEL_NAME ?? criticModel;
const providerTrace: {
  role: "author" | "critic" | "formatter" | "technical-critic";
  model: string;
  ordinal: number;
}[] = [];
const client = (
  model: string,
  role: "author" | "critic" | "formatter" | "technical-critic",
) => {
  const underlying = agentClientLayer({
    baseUrl:
      process.env.BAYMAX_MODEL_URL ??
      "https://opencode.ai/inference/go/openai/v1",
    model,
    protocol: "deepseek",
    apiKey,
    timeoutMs: 120_000,
    userAgent: "opencode/1.0.0",
  }).pipe(Layer.provide(httpClientLayer()));
  return Layer.effect(
    AgentClient,
    Effect.map(AgentClient, (agent) => ({
      ...agent,
      generateStructured: (request) =>
        Effect.sync(() => {
          providerTrace.push({
            role,
            model,
            ordinal: providerTrace.length + 1,
          });
        }).pipe(Effect.flatMap(() => agent.generateStructured(request))),
    })),
  ).pipe(Layer.provide(underlying));
};
const layer = InstructionalAuthoring.layer.pipe(
  Layer.provide(instructionalModelLayerWithCriticFormatterAndTechnical),
  Layer.provide(
    Layer.mergeAll(
      client(authorModel, "author"),
      Layer.effect(InstructionalCriticClient, AgentClient).pipe(
        Layer.provide(client(criticModel, "critic")),
      ),
      Layer.effect(InstructionalFormatClient, AgentClient).pipe(
        Layer.provide(client(formatModel, "formatter")),
      ),
      Layer.effect(InstructionalTechnicalCriticClient, AgentClient).pipe(
        Layer.provide(client(technicalModel, "technical-critic")),
      ),
    ),
  ),
);
const startedAt = performance.now();
if (unitInput.success) {
  if (priorReportPath || reviewPath)
    throw new Error(
      "Supply separate unit repair packets; no aggregate prior replay.",
    );
  const result = await Effect.runPromise(
    Effect.flatMap(InstructionalAuthoring, (service) =>
      service.authorDayUnits(unitInput.data),
    ).pipe(Effect.provide(layer)),
  );
  const output = {
    mode: "live-unit-set",
    modelRoutes: {
      author: authorModel,
      critic: criticModel,
      formatter: formatModel,
      technicalCritic: technicalModel,
    },
    providerTrace,
    elapsedMs: Math.round(performance.now() - startedAt),
    result,
    previews: result.units.map((unit) => lessonPublicView(unit.result)),
  };
  await writeFile(outputPath, JSON.stringify(output, null, 2), {
    flag: "wx",
    mode: 0o600,
  });
  console.log(
    JSON.stringify({
      status: result.status,
      modelRoutes: output.modelRoutes,
      providerTrace,
      units: result.units.map(({ binding, result }) => ({
        unitId: binding.unitId,
        status: result.status,
        attempts: result.attempts,
        formatCalls: result.formatCalls,
        reviews: result.reviews.length,
        technicalReviews: result.technicalReviews.length,
        findings: result.findings.length,
      })),
      elapsedMs: output.elapsedMs,
    }),
  );
} else {
  const input = LessonAuthoringInput.parse(rawInput);
  const result = await Effect.runPromise(
    Effect.flatMap(InstructionalAuthoring, (service) =>
      service.authorLesson(input, prior, additionalReview),
    ).pipe(Effect.provide(layer)),
  );
  const preview = lessonPublicView(result);
  const output = {
    mode: "live-model",
    modelRoutes: {
      author: authorModel,
      critic: criticModel,
      formatter: formatModel,
      technicalCritic: technicalModel,
    },
    providerTrace,
    elapsedMs: Math.round(performance.now() - startedAt),
    result,
    preview,
    ...(additionalReview ? { additionalReview } : {}),
  };
  await writeFile(outputPath, JSON.stringify(output, null, 2), {
    flag: "wx",
    mode: 0o600,
  });
  console.log(
    JSON.stringify({
      status: result.status,
      modelRoutes: output.modelRoutes,
      providerTrace,
      attempts: result.attempts,
      formatCalls: result.formatCalls,
      reviews: result.reviews.length,
      technicalReviews: result.technicalReviews.length,
      findings: result.findings.length,
      preview: preview !== null,
      elapsedMs: output.elapsedMs,
    }),
  );
}
