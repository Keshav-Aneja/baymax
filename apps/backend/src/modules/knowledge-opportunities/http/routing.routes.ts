import { Effect } from "effect";
import type { FastifyInstance } from "fastify";
import type { RouteContext } from "../../user-preference-engine/route-context.ts";
import { RoutingResearch } from "@baymax/knowledge-opportunity-engine/services";
import { validateIdParams } from "./source.validators.ts";
import {
  validateRoutingPlan,
  validateRoutingApproval,
} from "./routing.validators.ts";
import { runKnowledge } from "./errors.ts";
export function registerRouting(
  app: FastifyInstance,
  { runtime, auth, userId }: RouteContext,
) {
  const base = "/api/v1/knowledge/toolkit";
  app.get(base + "/capabilities", (req) => {
    auth.actor(req);
    return runKnowledge(
      runtime,
      Effect.flatMap(RoutingResearch, (s) => s.capabilities()),
    );
  });
  app.get(base + "/telemetry", (req) => {
    auth.owner(req);
    return runKnowledge(
      runtime,
      Effect.flatMap(RoutingResearch, (s) => s.telemetry(userId)),
    );
  });
  app.post(base + "/plans", (req) => {
    auth.owner(req);
    const input = validateRoutingPlan(req.body);
    return runKnowledge(
      runtime,
      Effect.flatMap(RoutingResearch, (s) => s.plan(userId, input)),
    );
  });
  app.get(base + "/plans/:id", (req) => {
    auth.owner(req);
    const { id } = validateIdParams(req.params);
    return runKnowledge(
      runtime,
      Effect.flatMap(RoutingResearch, (s) => s.getPlan(userId, id)),
    );
  });
  app.post(base + "/plans/:id/execute", (req) => {
    auth.owner(req);
    const { id } = validateIdParams(req.params),
      approval = validateRoutingApproval(req.body);
    return runKnowledge(
      runtime,
      Effect.flatMap(RoutingResearch, (s) => s.execute(userId, id, approval)),
    );
  });
  app.get(base + "/runs/:id", (req) => {
    auth.owner(req);
    const { id } = validateIdParams(req.params);
    return runKnowledge(
      runtime,
      Effect.flatMap(RoutingResearch, (s) => s.getRun(userId, id)),
    );
  });
  app.post(base + "/runs/:id/resume", (req) => {
    auth.owner(req);
    const { id } = validateIdParams(req.params),
      approval = validateRoutingApproval(req.body);
    return runKnowledge(
      runtime,
      Effect.flatMap(RoutingResearch, (s) => s.resume(userId, id, approval)),
    );
  });
}
