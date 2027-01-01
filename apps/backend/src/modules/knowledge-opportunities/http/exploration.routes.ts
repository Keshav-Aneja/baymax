import type { FastifyInstance } from "fastify";
import type { RouteContext } from "../../user-preference-engine/route-context.ts";
import { Effect } from "effect";
import { Exploration } from "@baymax/knowledge-opportunity-engine/services";
import { runKnowledge } from "./errors.ts";
import {
  validateExploration,
  validateFeedback,
} from "./exploration.validators.ts";
export function registerExploration(
  app: FastifyInstance,
  { runtime, auth, userId }: RouteContext,
): void {
  const base = "/api/v1/knowledge/exploration";
  app.post(base + "/generate", (req) => {
    auth.owner(req);
    const input = validateExploration(req.body);
    return runKnowledge(
      runtime,
      Effect.flatMap(Exploration, (s) => s.generate(userId, input)),
    );
  });
  app.get(base + "/hypotheses", (req) => {
    auth.actor(req);
    return runKnowledge(
      runtime,
      Effect.flatMap(Exploration, (s) => s.history(userId)),
    );
  });
  app.post(base + "/feedback", (req) => {
    auth.owner(req);
    const input = validateFeedback(req.body);
    return runKnowledge(
      runtime,
      Effect.flatMap(Exploration, (s) => s.feedback(userId, input)),
    );
  });
}
