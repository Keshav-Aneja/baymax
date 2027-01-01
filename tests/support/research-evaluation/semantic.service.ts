import { Effect, Layer } from "effect";
import { AgentClient, agentClientLayer } from "@baymax/clients/agent";
import { httpClientLayer } from "@baymax/clients/http";
import type { CaseObservation } from "./benchmark.observation.ts";
import type { BenchmarkCase } from "./benchmark.validators.ts";
import { semanticInput } from "./semantic.mappers.ts";
import {
  ProviderUsage,
  SemanticVerdict,
  validateVerdict,
} from "./semantic.validators.ts";

export const semanticModel = {
  provider: "OpenCode Console",
  model: "deepseek-v4.1-flash",
  documentedVersion: "DeepSeek-V4.1-Flash-1214",
  baseUrl: "https://opencode.ai/inference/openai/v1",
  peakInputMicrosPerMillion: 300_000,
  peakOutputMicrosPerMillion: 1_200_000,
} as const;
const maxCases = 20;
const maxInputBytes = 12_000;
const maxOutputTokens = 2_400;
const maxEstimatedMicros = 150_000;

export function createSemanticJudge(
  apiKey: string,
  transport: typeof fetch = fetch,
) {
  if (!apiKey.trim())
    throw new Error("BAYMAX_MODEL_KEY is required for live evaluation");
  let attempts = 0;
  let estimatedMicros = 0;
  let measuredInput = 0;
  let measuredOutput = 0;
  let chargedMicros = 0;
  const billingSources = new Set<string>();
  const guardedTransport: typeof fetch = async (input, init) => {
    if (
      String(input) !== semanticModel.baseUrl + "/chat/completions" ||
      init?.method !== "POST" ||
      typeof init.body !== "string" ||
      init.redirect !== "error"
    )
      throw new Error("Unexpected provider request");
    const inputBytes = Buffer.byteLength(init.body);
    // Conservative allowance for tokenizer and chat framing; peak non-cached price.
    const reservation = Math.ceil(
      ((inputBytes + 256) * semanticModel.peakInputMicrosPerMillion) /
        1_000_000 +
        (maxOutputTokens * semanticModel.peakOutputMicrosPerMillion) /
          1_000_000,
    );
    if (
      inputBytes > maxInputBytes ||
      attempts >= maxCases ||
      estimatedMicros + reservation > maxEstimatedMicros
    )
      throw new Error("Semantic evaluation budget exhausted");
    attempts++;
    estimatedMicros += reservation;
    const response = await transport(input, init);
    if (response.ok) {
      const raw: unknown = await response.clone().json();
      const parsed = ProviderUsage.parse(
        typeof raw === "object" && raw !== null && "usage" in raw
          ? raw.usage
          : undefined,
      );
      measuredInput += parsed.prompt_tokens;
      measuredOutput += parsed.completion_tokens;
      chargedMicros += Math.ceil(parsed.cost * 1_000_000);
      billingSources.add(parsed.opencode.billing_source);
      if (
        parsed.prompt_tokens > inputBytes + 256 ||
        parsed.completion_tokens > maxOutputTokens ||
        chargedMicros > maxEstimatedMicros
      )
        throw new Error("Provider exceeded request reservation");
    }
    return response;
  };
  const layer = agentClientLayer({
    baseUrl: semanticModel.baseUrl,
    model: semanticModel.model,
    protocol: "deepseek",
    timeoutMs: 60_000,
    apiKey,
  }).pipe(Layer.provide(httpClientLayer(guardedTransport)));
  return {
    async judge(scenario: BenchmarkCase, observation: CaseObservation) {
      const input = semanticInput(scenario, observation);
      const verdict = await Effect.runPromise(
        Effect.gen(function* () {
          const agent = yield* AgentClient;
          return yield* agent.generateStructured({
            messages: input.messages,
            schema: SemanticVerdict,
            maxOutputTokens,
          });
        }).pipe(Effect.provide(layer)),
      );
      return {
        caseId: scenario.id,
        ...validateVerdict(verdict, input.findingIds, input.claimIds),
      };
    },
    usage() {
      return {
        attempts,
        chargedMicros,
        billingSources: [...billingSources],
        reservedPeakCostMicros: estimatedMicros,
        inputTokens: measuredInput,
        outputTokens: measuredOutput,
        measuredPeakCostMicros: Math.ceil(
          (measuredInput * semanticModel.peakInputMicrosPerMillion) /
            1_000_000 +
            (measuredOutput * semanticModel.peakOutputMicrosPerMillion) /
              1_000_000,
        ),
      };
    },
  };
}
