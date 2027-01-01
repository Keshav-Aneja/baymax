import type { FastifyInstance } from "fastify";
import type { RouteContext } from "../../user-preference-engine/route-context.ts";
import { Effect } from "effect";
import { ResearchGateway } from "@baymax/knowledge-opportunity-engine/services";
import { runKnowledge } from "./errors.ts";
import { validateGatewaySearch } from "./research-gateway.validators.ts";

export function registerResearchGateway(
  app: FastifyInstance,
  { runtime, auth, userId }: RouteContext,
): void {
  const base = "/api/v1/knowledge/research-gateway";
  app.get(base + "/capabilities", (req) => {
    auth.actor(req);
    return runKnowledge(
      runtime,
      Effect.flatMap(ResearchGateway, (gateway) => gateway.capabilities()),
    );
  });
  app.get(base + "/executions", (req) => {
    auth.owner(req);
    return runKnowledge(
      runtime,
      Effect.flatMap(ResearchGateway, (gateway) => gateway.history(userId)),
    );
  });
  app.post(base + "/search", (req) => {
    auth.owner(req);
    const input = validateGatewaySearch(req.body);
    return runKnowledge(
      runtime,
      Effect.flatMap(ResearchGateway, (gateway) =>
        gateway.search(userId, input),
      ),
    );
  });
}
