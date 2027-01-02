import { Effect, Layer } from "effect";
import {
  AgentClient,
  agentClientLayer,
  type DecisionChoice,
} from "@baymax/clients/agent";
import { HttpClient, httpClientLayer } from "@baymax/clients/http";
import type { CaseObservation } from "./benchmark.observation.ts";
import type { BenchmarkCase } from "./benchmark.validators.ts";
import { mapDecisionVerdicts, semanticInput } from "./semantic.mappers.ts";
import {
  DecisionResponse,
  GoUsage,
  validateAnswers,
} from "./semantic.validators.ts";

export const semanticModel = {
  provider: "OpenCode Go",
  model: "jev-1.16",
  userAgent: "baymax-research-evaluation/2.0",
  baseUrl: "https://opencode.ai/inference/go/systemone/v1",
  usageUrl: "https://opencode.ai/inference/go/v1/usage",
  inputMicrosPerMillion: 42_000,
  outputMicrosPerMillion: 0,
} as const;
const maxCases = 20;
const maxInputBytes = 20_000;
const maxAllowanceMicros = 25_000;

export function createSemanticJudge(
  apiKey: string,
  transport: typeof fetch = fetch,
) {
  if (!apiKey.trim())
    throw new Error("BAYMAX_MODEL_KEY is required for live evaluation");
  let attempts = 0,
    usageChecks = 0,
    reservedMicros = 0,
    measuredInput = 0,
    measuredOutput = 0,
    allowanceMicros = 0,
    chargedMicros = 0;
  const billingSources = new Set<string>();
  const guardedTransport: typeof fetch = async (input, init) => {
    if (init?.redirect !== "error")
      throw new Error("Unexpected redirect policy");
    if (String(input) === semanticModel.usageUrl && init.method === "GET") {
      if (usageChecks >= maxCases) throw new Error("Usage check limit reached");
      usageChecks++;
      return transport(input, init);
    }
    if (
      String(input) !== semanticModel.baseUrl + "/systemone" ||
      init.method !== "POST" ||
      typeof init.body !== "string"
    )
      throw new Error("Unexpected provider request");
    const inputBytes = Buffer.byteLength(init.body);
    const reservation = Math.ceil(
      (3 * (inputBytes + 1024) * semanticModel.inputMicrosPerMillion) /
        1_000_000,
    );
    if (
      inputBytes > maxInputBytes ||
      attempts >= maxCases ||
      reservedMicros + reservation > maxAllowanceMicros
    )
      throw new Error("Semantic evaluation allowance exhausted");
    attempts++;
    reservedMicros += reservation;
    return transport(input, init);
  };
  const http = httpClientLayer(guardedTransport);
  const agent = agentClientLayer({
    baseUrl: semanticModel.baseUrl,
    model: semanticModel.model,
    timeoutMs: 60_000,
    userAgent: semanticModel.userAgent,
    apiKey,
  }).pipe(Layer.provide(http));
  const layer = Layer.merge(http, agent);
  async function judgeDecision(input: {
    state: string;
    questions: Readonly<Record<string, DecisionChoice>>;
  }) {
    const raw = await Effect.runPromise(
      Effect.gen(function* () {
        const client = yield* HttpClient;
        const meter = GoUsage.parse(
          yield* client.requestJson({
            url: new URL(semanticModel.usageUrl),
            method: "GET",
            headers: {
              Authorization: "Bearer " + apiKey,
              "User-Agent": semanticModel.userAgent,
            },
          }),
        );
        if (
          Object.values(meter.usage).some(
            (m) => m.status !== "ok" || m.percent >= 95,
          )
        )
          throw new Error(
            "Go allowance unavailable or nearing exhaustion; no paid fallback",
          );
        const model = yield* AgentClient;
        return yield* model.generateDecision({
          state: input.state,
          questions: input.questions,
          schema: DecisionResponse,
        });
      }).pipe(Effect.provide(layer)),
    );
    const usage = raw.usage;
    measuredInput += usage.input_tokens;
    measuredOutput += usage.output_tokens;
    chargedMicros += Math.ceil(usage.cost * 1_000_000);
    const chargedAllowance = Math.ceil(
      (usage.opencode.allowance ??
        (usage.input_tokens * semanticModel.inputMicrosPerMillion) /
          1_000_000_000_000) * 1_000_000,
    );
    allowanceMicros += chargedAllowance;
    billingSources.add(usage.opencode.billing_source);
    if (
      !["go", "go-plus"].includes(usage.opencode.billing_source) ||
      usage.cost !== 0 ||
      allowanceMicros > maxAllowanceMicros ||
      allowanceMicros > reservedMicros
    )
      throw new Error(
        "Unexpected billable usage or allowance overrun; stopping without retry",
      );
    return validateAnswers(raw, input.questions);
  }
  return {
    judgeDecision,
    async judge(scenario: BenchmarkCase, observation: CaseObservation) {
      const input = semanticInput(scenario, observation);
      return {
        caseId: scenario.id,
        ...mapDecisionVerdicts(input, await judgeDecision(input)),
      };
    },
    usage() {
      return {
        attempts,
        usageChecks,
        chargedMicros,
        billingSources: [...billingSources],
        reservedAllowanceMicros: reservedMicros,
        measuredAllowanceMicros: allowanceMicros,
        inputTokens: measuredInput,
        outputTokens: measuredOutput,
      };
    },
  };
}
