import type { FastifyInstance } from "fastify";
import type { RouteContext } from "../../user-preference-engine/route-context.ts";
import { Effect } from "effect";
import { Orchestration } from "@baymax/knowledge-opportunity-engine/services";
import { runKnowledge } from "./errors.ts";
import {
  validateRun,
  validateOpportunityFeedback,
} from "./orchestration.validators.ts";
export function registerOrchestration(
  app: FastifyInstance,
  { runtime, auth, userId }: RouteContext,
): void {
  const base = "/api/v1/knowledge/orchestration";
  app.post(base + "/run", (req) => {
    auth.owner(req);
    const input = validateRun(req.body);
    return runKnowledge(
      runtime,
      Effect.flatMap(Orchestration, (s) => s.run(userId, input)),
    );
  });
  app.get(base + "/runs", (req) => {
    auth.actor(req);
    return runKnowledge(
      runtime,
      Effect.flatMap(Orchestration, (s) => s.runs(userId)),
    );
  });
  app.post(base + "/feedback", (req) => {
    auth.owner(req);
    const input = validateOpportunityFeedback(req.body);
    return runKnowledge(
      runtime,
      Effect.flatMap(Orchestration, (s) => s.feedback(userId, input)),
    );
  });
  app.get(base + "/evaluation", (req) => {
    auth.actor(req);
    return runKnowledge(
      runtime,
      Effect.flatMap(Orchestration, (s) => s.evaluation(userId)),
    );
  });
}
