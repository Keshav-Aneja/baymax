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
  LessonFinding,
} from "@baymax/contracts/learning-sessions/lesson-draft";
import {
  InstructionalAuthoring,
  lessonPublicView,
} from "@baymax/learning-session-engine/authoring";
import { agentClientLayer } from "@baymax/clients/agent";
import { httpClientLayer } from "@baymax/clients/http";
import { instructionalModelLayer } from "../apps/backend/src/modules/learning-sessions/adapters/instructional-model.service.ts";

const [packetPath, outputPath, priorReportPath, reviewPath] =
  process.argv.slice(2);
const apiKey = process.env.BAYMAX_MODEL_KEY;
if (!packetPath || !outputPath || !apiKey) {
  throw new Error(
    "Usage: BAYMAX_MODEL_KEY=<secure environment> node --import tsx scripts/evaluate-instructional-authoring.mts <private-input.json> <private-output.json>",
  );
}
const input = LessonAuthoringInput.parse(
  JSON.parse(await readFile(packetPath, "utf8")),
);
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
const agent = agentClientLayer({
  baseUrl:
    process.env.BAYMAX_MODEL_URL ??
    "https://opencode.ai/inference/go/openai/v1",
  model: process.env.BAYMAX_MODEL_NAME ?? "deepseek-v4.1-flash",
  protocol: "deepseek",
  apiKey,
  timeoutMs: 120_000,
  userAgent: "opencode/1.0.0",
}).pipe(Layer.provide(httpClientLayer()));
const layer = InstructionalAuthoring.layer.pipe(
  Layer.provide(instructionalModelLayer),
  Layer.provide(agent),
);
const startedAt = performance.now();
const result = await Effect.runPromise(
  Effect.flatMap(InstructionalAuthoring, (service) =>
    service.authorLesson(input, prior, additionalReview),
  ).pipe(Effect.provide(layer)),
);
const preview = lessonPublicView(result);
const output = {
  mode: "live-model",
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
    attempts: result.attempts,
    reviews: result.reviews.length,
    findings: result.findings.length,
    preview: preview !== null,
    elapsedMs: output.elapsedMs,
  }),
);
