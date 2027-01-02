import type { FastifyInstance } from "fastify";
import type { RouteContext } from "../../user-preference-engine/route-context.ts";
import { Effect } from "effect";
import { ScholarlyResearch } from "@baymax/knowledge-opportunity-engine/services";
import { runKnowledge } from "./errors.ts";
import {
  validateScholarlyRequest,
  validateScholarlyHistory,
} from "./scholarly.validators.ts";
export function registerScholarly(
  app: FastifyInstance,
  { runtime, auth, userId }: RouteContext,
) {
  const base = "/api/v1/knowledge/scholarly";
  app.get(base + "/capabilities", (req) => {
    auth.actor(req);
    return runKnowledge(
      runtime,
      Effect.flatMap(ScholarlyResearch, (s) => s.capabilities()),
    );
  });
  app.get(base + "/observations", (req) => {
    auth.owner(req);
    const { limit } = validateScholarlyHistory(req.query);
    return runKnowledge(
      runtime,
      Effect.flatMap(ScholarlyResearch, (s) => s.observations(userId, limit)),
    );
  });
  app.post(base + "/execute", (req) => {
    auth.owner(req);
    const input = validateScholarlyRequest(req.body);
    return runKnowledge(
      runtime,
      Effect.flatMap(ScholarlyResearch, (s) => s.run(userId, input)),
    );
  });
}
