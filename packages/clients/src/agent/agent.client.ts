import { Context, Effect, Layer } from "effect";
import type { z } from "zod";
import { HttpClient } from "../http/http.service.ts";
import { AgentClientError } from "./agent.errors.ts";
import {
  type AgentProviderConfig,
  validateAgentConfig,
  validateOutputLimit,
  validateStructuredResponse,
} from "./agent.validators.ts";
import { type AgentMessage, toCompletionRequest } from "./agent.mappers.ts";

export { AgentClientError };
export type { AgentProviderConfig, AgentMessage };

export interface StructuredRequest<A> {
  readonly messages: readonly AgentMessage[];
  readonly maxOutputTokens?: number;
  readonly schema: z.ZodType<A, z.ZodTypeDef, unknown>;
}
export interface AgentClientService {
  readonly generateStructured: <A>(
    request: StructuredRequest<A>,
  ) => Effect.Effect<A, AgentClientError>;
}
export class AgentClient extends Context.Tag("@baymax/clients/AgentClient")<
  AgentClient,
  AgentClientService
>() {}

/** Shared provider boundary: feature prompts and schemas are supplied by the caller. */
export function agentClientLayer(config: AgentProviderConfig) {
  return Layer.effect(
    AgentClient,
    Effect.gen(function* () {
      const http = yield* HttpClient;
      const service: AgentClientService = {
        generateStructured: <A>({
          messages,
          schema,
          maxOutputTokens,
        }: StructuredRequest<A>) =>
          Effect.gen(function* () {
            const request = yield* Effect.try({
              try: () =>
                toCompletionRequest(
                  validateAgentConfig(config),
                  messages,
                  validateOutputLimit(maxOutputTokens),
                ),
              catch: () =>
                new AgentClientError({ kind: "invalid-configuration" }),
            });
            const raw = yield* http.requestJson(request).pipe(
              Effect.mapError(
                (error) =>
                  new AgentClientError({
                    kind:
                      error.kind === "invalid-request"
                        ? "invalid-configuration"
                        : "provider-error",
                    ...(error.status === undefined
                      ? {}
                      : { status: error.status }),
                  }),
              ),
            );
            return yield* Effect.try({
              try: () => validateStructuredResponse(raw, schema),
              catch: () => new AgentClientError({ kind: "invalid-output" }),
            });
          }).pipe(Effect.withSpan("agent.generate-structured")),
      };
      return service;
    }),
  );
}
