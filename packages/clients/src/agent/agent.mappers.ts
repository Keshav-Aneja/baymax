import type { AgentProviderConfig } from "./agent.validators.ts";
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
    ...(config.apiKey
      ? { headers: { Authorization: "Bearer " + config.apiKey } }
      : {}),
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
