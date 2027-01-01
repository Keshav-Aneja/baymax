import type { FastifyInstance } from "fastify";
import { Effect } from "effect";
import type { RouteContext } from "../../user-preference-engine/route-context.ts";
import { SourceIntelligence } from "@baymax/knowledge-opportunity-engine/services";
import { runKnowledge } from "./errors.ts";
import {
  candidateDecision,
  monitoringDecision,
  evaluationInput,
} from "./source-intelligence.validators.ts";

export function registerSourceIntelligence(
  app: FastifyInstance,
  { runtime, auth, userId }: RouteContext,
): void {
  const base = "/api/v1/knowledge/source-intelligence";
  app.post(base + "/discover", (req) => {
    auth.owner(req);
    return runKnowledge(
      runtime,
      Effect.flatMap(SourceIntelligence, (s) => s.discover(userId)),
    );
  });
  app.get(base + "/candidates", (req) => {
    auth.actor(req);
    return runKnowledge(
      runtime,
      Effect.flatMap(SourceIntelligence, (s) => s.candidates(userId)),
    );
  });
  app.post(base + "/decide", (req) => {
    auth.owner(req);
    const input = candidateDecision(req.body);
    return runKnowledge(
      runtime,
      Effect.flatMap(SourceIntelligence, (s) => s.decide(userId, input)),
    );
  });
  app.post(base + "/monitor", (req) => {
    auth.owner(req);
    const input = monitoringDecision(req.body);
    return runKnowledge(
      runtime,
      Effect.flatMap(SourceIntelligence, (s) => s.monitor(userId, input)),
    );
  });
  app.post(base + "/evaluate", (req) => {
    auth.owner(req);
    const input = evaluationInput(req.body);
    return runKnowledge(
      runtime,
      Effect.flatMap(SourceIntelligence, (s) => s.evaluate(userId, input)),
    );
  });
  app.get(base + "/evaluations", (req) => {
    auth.actor(req);
    return runKnowledge(
      runtime,
      Effect.flatMap(SourceIntelligence, (s) => s.evaluations(userId)),
    );
  });
}
