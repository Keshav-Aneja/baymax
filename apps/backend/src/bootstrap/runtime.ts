import { learnerReaderLayer } from "../modules/knowledge-opportunities/adapters/learner-context.service.ts";
import {
  Sources,
  Discovery,
  SourceIntelligence,
  LearningPlanner,
  Exploration,
  OpportunityBank,
} from "@baymax/knowledge-opportunity-engine/services";
import { knowledgeSqliteLayer } from "@baymax/persistence/knowledge-opportunities";
import { PublicHttpClient, publicHttpLayer } from "@baymax/clients/http";
import { connectorsLayer } from "../modules/knowledge-opportunities/providers/connectors.service.ts";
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
  publicNetwork: Layer.Layer<PublicHttpClient> = publicHttpLayer(),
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
  const learner = layer.pipe(Layer.provide(sqliteLayer(path)));
  const knowledge = Layer.mergeAll(
    Sources.layer,
    Discovery.layer,
    SourceIntelligence.layer,
    LearningPlanner.layer,
    Exploration.layer,
    OpportunityBank.layer.pipe(Layer.provide(Discovery.layer)),
  ).pipe(
    Layer.provide(knowledgeSqliteLayer(path)),
    Layer.provide(learnerReaderLayer),
    Layer.provide(learner),
    Layer.provide(connectorsLayer.pipe(Layer.provide(publicNetwork))),
  );
  return ManagedRuntime.make(Layer.merge(learner, knowledge));
}
export type AppRuntime = ReturnType<typeof createRuntime>;
