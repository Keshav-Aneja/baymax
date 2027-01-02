import { readFile, writeFile } from "node:fs/promises";
import { Effect, Layer, ManagedRuntime } from "effect";
import { AgentClient, agentClientLayer } from "@baymax/clients/agent";
import { httpClientLayer } from "@baymax/clients/http";
import { LessonAuthoringInput } from "@baymax/contracts/learning-sessions/lesson-draft";
import { createSourceFactBrief } from "../apps/backend/src/modules/learning-sessions/adapters/source-fact-brief.service.ts";

// Deliberately opt-in offline input -> real provider evaluation only. This is
// not invoked by ordinary search, curriculum drafting, or lesson approval.
const [inputPath, outputPath] = process.argv.slice(2);
const apiKey = process.env.BAYMAX_MODEL_KEY;
if (
  process.env.BAYMAX_SOURCE_FACT_EXPERIMENT !== "1" ||
  !inputPath ||
  !outputPath ||
  inputPath === outputPath ||
  !apiKey
) {
  throw new Error(
    "Specify explicit evaluation opt-in, authorized model key, private actual source packet input and distinct private output path.",
  );
}
const input = LessonAuthoringInput.parse(
  JSON.parse(await readFile(inputPath, "utf8")),
);
function runtime(model: "deepseek-v4.1-flash" | "deepseek-v4-pro") {
  return ManagedRuntime.make(
    agentClientLayer({
      baseUrl: "https://opencode.ai/inference/go/openai/v1",
      model,
      apiKey: apiKey!,
      protocol: "deepseek",
      timeoutMs: 120_000,
      userAgent: "baymax-source-fact-evaluation/1.0",
    }).pipe(Layer.provide(httpClientLayer())),
  );
}
const flash = runtime("deepseek-v4.1-flash");
const pro = runtime("deepseek-v4-pro");
try {
  const extraction = await flash.runPromise(AgentClient);
  const reviewer = await pro.runPromise(AgentClient);
  const result = await Effect.runPromise(
    createSourceFactBrief(extraction, reviewer)(input),
  );
  // Save only within the caller-chosen private evaluation location; raw
  // evidence and provider output should never be committed to the public repo.
  await writeFile(outputPath, JSON.stringify(result, null, 2), { mode: 0o600 });
  process.stdout.write(`Source fact brief: ${result.kind}\n`);
} finally {
  await Promise.all([flash.dispose(), pro.dispose()]);
}
