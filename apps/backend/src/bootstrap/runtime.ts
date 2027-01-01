import { Effect, Layer, ManagedRuntime } from "effect";
import { sqliteLayer } from "@baymax/persistence/user-preference-engine";
import { servicesLayer } from "@baymax/user-preference-engine/services";
import {
  AgentClient,
  agentClientLayer,
  type AgentProviderConfig,
} from "@baymax/clients/agent";
import { httpClientLayer } from "@baymax/clients/http";
import { createModelInterpreter } from "../modules/user-preference-engine/adapters/model-interpreter.ts";

export function createRuntime(
  path: string,
  model?: AgentProviderConfig,
  transport?: typeof fetch,
) {
  const layer =
    model === undefined
      ? servicesLayer()
      : Layer.unwrapEffect(
          Effect.map(AgentClient, (client) =>
            servicesLayer(createModelInterpreter(client)),
          ),
        ).pipe(
          Layer.provide(
            agentClientLayer(model).pipe(
              Layer.provide(httpClientLayer(transport)),
            ),
          ),
        );
  return ManagedRuntime.make(layer.pipe(Layer.provide(sqliteLayer(path))));
}
export type AppRuntime = ReturnType<typeof createRuntime>;
