/** Live technical-only audit of an actual existing candidate, no re-authoring or approval. */
import { readFile, writeFile } from "node:fs/promises";
import { Effect, Layer } from "effect";
import { z } from "zod";
import {
  LessonAuthoringInput,
  LessonAuthoringResult,
} from "@baymax/contracts/learning-sessions/lesson-draft";
import {
  InstructionalModel,
  bindTechnicalReview,
} from "@baymax/learning-session-engine/authoring";
import { agentClientLayer } from "@baymax/clients/agent";
import { httpClientLayer } from "@baymax/clients/http";
import { instructionalModelLayer } from "../apps/backend/src/modules/learning-sessions/adapters/instructional-model.service.ts";

const [packetPath, priorPath, outputPath] = process.argv.slice(2);
const apiKey = process.env.BAYMAX_MODEL_KEY;
if (!packetPath || !priorPath || !outputPath || !apiKey)
  throw new Error(
    "Usage: secure BAYMAX_MODEL_KEY node --import tsx scripts/evaluate-technical-review.mts input.json actual-prior.json private-output.json",
  );
const input = LessonAuthoringInput.parse(
  JSON.parse(await readFile(packetPath, "utf8")),
);
const prior = z
  .object({ result: LessonAuthoringResult })
  .parse(JSON.parse(await readFile(priorPath, "utf8"))).result;
const draft = prior.draft;
if (
  !draft ||
  JSON.stringify(draft.session) !== JSON.stringify(input.session) ||
  JSON.stringify(draft.evidence) !== JSON.stringify(input.evidence)
)
  throw new Error("Exact actual prior session and evidence required.");
const model = process.env.BAYMAX_TECHNICAL_MODEL_NAME ?? "deepseek-v4-pro";
const agent = agentClientLayer({
  baseUrl:
    process.env.BAYMAX_MODEL_URL ??
    "https://opencode.ai/inference/go/openai/v1",
  model,
  protocol: "deepseek",
  apiKey,
  timeoutMs: 120_000,
  userAgent: "opencode/1.0.0",
}).pipe(Layer.provide(httpClientLayer()));
const startingAt = performance.now();
const review = await Effect.runPromise(
  Effect.gen(function* () {
    const port = yield* InstructionalModel;
    if (!port.technicalCritique)
      throw new Error("Technical verifier not available");
    const result = yield* port.technicalCritique(input, {
      promise: draft.promise,
      blocks: draft.blocks,
      check: draft.check,
    });
    return bindTechnicalReview(draft, result);
  }).pipe(Effect.provide(instructionalModelLayer), Effect.provide(agent)),
);
const output = {
  mode: "live-technical-review",
  model,
  role: "technical-critic",
  elapsedMs: Math.round(performance.now() - startingAt),
  priorStatus: prior.status,
  review,
};
await writeFile(outputPath, JSON.stringify(output, null, 2), {
  flag: "wx",
  mode: 0o600,
});
console.log(
  JSON.stringify({
    mode: output.mode,
    model,
    role: output.role,
    priorStatus: prior.status,
    verdict: review.verdict,
    findings: review.findings.length,
    validationFindings: review.validationFindings.length,
    verifiedClaims: review.verifiedClaims.length,
    elapsedMs: output.elapsedMs,
  }),
);
