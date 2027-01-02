import { Effect } from "effect";
import type { FastifyInstance } from "fastify";
import type { RouteContext } from "../../user-preference-engine/route-context.ts";
import { EmergingResearch } from "@baymax/knowledge-opportunity-engine/services";
import { runKnowledge } from "./errors.ts";
import {
  validateEmergingRequest,
  validateEmergingHistory,
} from "./emerging.validators.ts";
export function registerEmerging(
  app: FastifyInstance,
  { runtime, auth, userId }: RouteContext,
) {
  const base = "/api/v1/knowledge/emerging";
  app.get(base + "/capabilities", (req) => {
    auth.actor(req);
    return runKnowledge(
      runtime,
      Effect.flatMap(EmergingResearch, (s) => s.capabilities()),
    );
  });
  app.get(base + "/observations", (req) => {
    auth.owner(req);
    const { limit } = validateEmergingHistory(req.query);
    return runKnowledge(
      runtime,
      Effect.flatMap(EmergingResearch, (s) => s.observations(userId, limit)),
    );
  });
  app.get(base + "/clusters", (req) => {
    auth.owner(req);
    return runKnowledge(
      runtime,
      Effect.flatMap(EmergingResearch, (s) => s.clusters(userId)),
    );
  });
  app.post(base + "/execute", (req) => {
    auth.owner(req);
    const input = validateEmergingRequest(req.body);
    return runKnowledge(
      runtime,
      Effect.flatMap(EmergingResearch, (s) => s.run(userId, input)),
    );
  });
}
