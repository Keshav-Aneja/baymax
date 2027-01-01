import type { FastifyInstance } from "fastify";
import type { RouteContext } from "../../user-preference-engine/route-context.ts";
import { Effect } from "effect";
import { OpportunityBank } from "@baymax/knowledge-opportunity-engine/services";
import { runKnowledge } from "./errors.ts";
import {
  validateBankBuild,
  validateDirectOpportunity,
  validateTransition,
} from "./opportunities.validators.ts";
export function registerOpportunityBank(
  app: FastifyInstance,
  { runtime, auth, userId }: RouteContext,
): void {
  const base = "/api/v1/knowledge/opportunities";
  app.post(base + "/build", (req) => {
    auth.owner(req);
    const input = validateBankBuild(req.body);
    return runKnowledge(
      runtime,
      Effect.flatMap(OpportunityBank, (s) => s.build(userId, input)),
    );
  });
  app.post(base + "/add", (req) => {
    auth.owner(req);
    const input = validateDirectOpportunity(req.body);
    return runKnowledge(
      runtime,
      Effect.flatMap(OpportunityBank, (s) => s.add(userId, input)),
    );
  });
  app.post(base + "/transition", (req) => {
    auth.owner(req);
    const input = validateTransition(req.body);
    return runKnowledge(
      runtime,
      Effect.flatMap(OpportunityBank, (s) => s.transition(userId, input)),
    );
  });
  app.get(base, (req) => {
    auth.actor(req);
    return runKnowledge(
      runtime,
      Effect.flatMap(OpportunityBank, (s) => s.list(userId)),
    );
  });
  app.get(base + "/qualified", (req) => {
    auth.actor(req);
    return runKnowledge(
      runtime,
      Effect.flatMap(OpportunityBank, (s) => s.qualified(userId)),
    );
  });
}
