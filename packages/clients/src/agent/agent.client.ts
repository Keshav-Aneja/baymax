import { Context, Effect, Layer } from "effect";
import type { z } from "zod";
import { HttpClient } from "../http/http.service.ts";
import { AgentClientError } from "./agent.errors.ts";
import {
  type AgentProviderConfig,
  type DecisionChoice,
  DecisionInput,
  validateAgentConfig,
  validateOutputLimit,
  validateStructuredResponse,
} from "./agent.validators.ts";
import {
  type AgentMessage,
  toCompletionRequest,
  toDecisionRequest,
} from "./agent.mappers.ts";

export { AgentClientError };
export type { AgentProviderConfig, AgentMessage, DecisionChoice };

export interface DecisionRequest<A> {
  readonly state: string;
  readonly questions: Readonly<Record<string, DecisionChoice>>;
  readonly schema: z.ZodType<A, unknown>;
}

export interface StructuredRequest<A> {
  readonly messages: readonly AgentMessage[];
  readonly maxOutputTokens?: number;
  /** Stable, non-sensitive conversation scope for providers that require it. */
  readonly sessionId?: string;
  readonly schema: z.ZodType<A, unknown>;
}
export interface AgentClientService {
  readonly generateDecision: <A>(
    request: DecisionRequest<A>,
  ) => Effect.Effect<A, AgentClientError>;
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
      const requestProvider = (
        request: Parameters<typeof http.requestJson>[0],
      ) =>
        http.requestJson(request).pipe(
          Effect.mapError(
            (error) =>
              new AgentClientError({
                kind:
                  error.kind === "invalid-request"
                    ? "invalid-configuration"
                    : "provider-error",
                ...(error.status === undefined ? {} : { status: error.status }),
              }),
          ),
        );
      const service: AgentClientService = {
        generateDecision: <A>({
          state,
          questions,
          schema,
        }: DecisionRequest<A>) =>
          Effect.gen(function* () {
            const request = yield* Effect.try({
              try: () => {
                const validated = DecisionInput.parse({ state, questions });
                return toDecisionRequest(
                  validateAgentConfig(config),
                  validated.state,
                  validated.questions,
                );
              },
              catch: () =>
                new AgentClientError({ kind: "invalid-configuration" }),
            });
            const raw = yield* requestProvider(request);
            return yield* Effect.try({
              try: () => schema.parse(raw),
              catch: () => new AgentClientError({ kind: "invalid-output" }),
            });
          }).pipe(Effect.withSpan("agent.generate-decision")),

        generateStructured: <A>({
          messages,
          schema,
          maxOutputTokens,
          sessionId,
        }: StructuredRequest<A>) =>
          Effect.gen(function* () {
            const request = yield* Effect.try({
              try: () =>
                toCompletionRequest(
                  validateAgentConfig(config),
                  messages,
                  validateOutputLimit(maxOutputTokens),
                  sessionId,
                ),
              catch: () =>
                new AgentClientError({ kind: "invalid-configuration" }),
            });
            const raw = yield* requestProvider(request);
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
