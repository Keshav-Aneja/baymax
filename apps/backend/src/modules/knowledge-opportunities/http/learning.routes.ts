import type { FastifyInstance } from "fastify";
import type { RouteContext } from "../../user-preference-engine/route-context.ts";
import { Effect } from "effect";
import { LearningPlanner } from "@baymax/knowledge-opportunity-engine/services";
import { runKnowledge } from "./errors.ts";
import {
  validatePlanRequest,
  validateObjectiveRequest,
  validatePrerequisiteInput,
} from "./learning.validators.ts";

export function registerLearningPlanner(
  app: FastifyInstance,
  { runtime, auth, userId }: RouteContext,
): void {
  const base = "/api/v1/knowledge/learning";
  app.post(base + "/plan", (req) => {
    auth.owner(req);
    const input = validatePlanRequest(req.body);
    return runKnowledge(
      runtime,
      Effect.flatMap(LearningPlanner, (s) => s.generate(userId, input)),
    );
  });
  app.post(base + "/objective", (req) => {
    auth.owner(req);
    const { planId, intentId } = validateObjectiveRequest(req.body);
    return runKnowledge(
      runtime,
      Effect.flatMap(LearningPlanner, (s) =>
        s.objectiveForIntent(userId, planId, intentId),
      ),
    );
  });
  app.get(base + "/plans", (req) => {
    auth.actor(req);
    return runKnowledge(
      runtime,
      Effect.flatMap(LearningPlanner, (s) => s.plans(userId)),
    );
  });
  app.post(base + "/prerequisites", (req) => {
    auth.owner(req);
    const input = validatePrerequisiteInput(req.body);
    return runKnowledge(
      runtime,
      Effect.flatMap(LearningPlanner, (s) =>
        s.confirmPrerequisite(userId, input),
      ),
    );
  });
  app.get(base + "/prerequisites", (req) => {
    auth.actor(req);
    return runKnowledge(
      runtime,
      Effect.flatMap(LearningPlanner, (s) => s.prerequisites(userId)),
    );
  });
}
