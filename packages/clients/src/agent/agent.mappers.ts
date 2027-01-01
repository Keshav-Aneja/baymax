import type {
  AgentProviderConfig,
  DecisionChoice,
} from "./agent.validators.ts";
import type { JsonRequest } from "../http/http.service.ts";

export type AgentMessage = {
  readonly role: "system" | "user" | "assistant";
  readonly content: string;
};

export function toCompletionRequest(
  config: AgentProviderConfig,
  messages: readonly AgentMessage[],
  maxOutputTokens?: number,
): JsonRequest {
  const url = new URL(config.baseUrl);
  url.pathname = url.pathname.replace(/\/$/, "") + "/chat/completions";
  return {
    url,
    method: "POST",
    headers: {
      ...(config.apiKey ? { Authorization: "Bearer " + config.apiKey } : {}),
      ...(config.userAgent ? { "User-Agent": config.userAgent } : {}),
    },
    timeoutMs: config.timeoutMs ?? 20_000,
    body: {
      model: config.model,
      response_format: { type: "json_object" },
      temperature: 0,
      ...(config.protocol === "deepseek"
        ? { thinking: { type: "disabled" } }
        : {}),
      ...(maxOutputTokens === undefined
        ? {}
        : config.protocol === "deepseek"
          ? { max_tokens: maxOutputTokens }
          : { max_completion_tokens: maxOutputTokens }),
      messages,
    },
  };
}

export function toDecisionRequest(
  config: AgentProviderConfig,
  state: string,
  questions: Readonly<Record<string, DecisionChoice>>,
): JsonRequest {
  const url = new URL(config.baseUrl);
  url.pathname = url.pathname.replace(/\/$/, "") + "/systemone";
  return {
    url,
    method: "POST",
    headers: {
      ...(config.apiKey ? { Authorization: "Bearer " + config.apiKey } : {}),
      ...(config.userAgent ? { "User-Agent": config.userAgent } : {}),
    },
    timeoutMs: config.timeoutMs ?? 20_000,
    body: { model: config.model, state, questions },
  };
}
