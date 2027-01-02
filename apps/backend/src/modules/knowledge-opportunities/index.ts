import { registerCurriculum } from "./http/curriculum.routes.ts";
import { registerRouting } from "./http/routing.routes.ts";
import { registerSessionResearch } from "./http/session-research.routes.ts";
import { registerEmerging } from "./http/emerging.routes.ts";
import { registerAcquisition } from "./http/acquisition.routes.ts";
import { registerScholarly } from "./http/scholarly.routes.ts";
import { registerResearchGateway } from "./http/research-gateway.routes.ts";
import type { FastifyInstance } from "fastify";
import type { RouteContext } from "../user-preference-engine/route-context.ts";
import { Effect } from "effect";
import {
  Sources,
  Discovery,
} from "@baymax/knowledge-opportunity-engine/services";
import { runKnowledge } from "./http/errors.ts";
import {
  validateSource,
  validateImport,
  validateIdParams,
  validateDocumentQuery,
  validateDiscoveryQuery,
} from "./http/source.validators.ts";

import { registerSourceIntelligence } from "./http/source-intelligence.routes.ts";

import { registerLearningPlanner } from "./http/learning.routes.ts";

import { registerExploration } from "./http/exploration.routes.ts";

import { registerOpportunityBank } from "./http/opportunities.routes.ts";

import { registerOrchestration } from "./http/orchestration.routes.ts";

export function registerKnowledgeOpportunities(
  app: FastifyInstance,
  { runtime, auth, userId }: RouteContext,
): void {
  registerRouting(app, { runtime, auth, userId });
  registerSessionResearch(app, { runtime, auth, userId });
  registerResearchGateway(app, { runtime, auth, userId });
  registerScholarly(app, { runtime, auth, userId });
  registerAcquisition(app, { runtime, auth, userId });
  registerEmerging(app, { runtime, auth, userId });
  registerSourceIntelligence(app, { runtime, auth, userId });
  registerLearningPlanner(app, { runtime, auth, userId });
  registerCurriculum(app, { runtime, auth, userId });
  registerExploration(app, { runtime, auth, userId });
  registerOpportunityBank(app, { runtime, auth, userId });
  registerOrchestration(app, { runtime, auth, userId });
  const base = "/api/v1/knowledge";
  app.get(base + "/connectors", (req) => {
    auth.actor(req);
    return runKnowledge(
      runtime,
      Effect.flatMap(Sources, (s) => s.capabilities()),
    );
  });
  app.get(base + "/sources", (req) => {
    auth.actor(req);
    return runKnowledge(
      runtime,
      Effect.flatMap(Sources, (s) => s.list(userId)),
    );
  });
  app.post(base + "/sources", async (req, res) => {
    auth.owner(req);
    const source = validateSource(req.body);
    return res.code(201).send(
      await runKnowledge(
        runtime,
        Effect.flatMap(Sources, (s) => s.register(userId, source)),
      ),
    );
  });
  app.post(base + "/sources/:id/sync", async (req, res) => {
    auth.owner(req);
    const { id } = validateIdParams(req.params);
    const result = await runKnowledge(
      runtime,
      Effect.flatMap(Sources, (s) => s.sync(userId, id)),
    );
    return res.code(result.status === "failed" ? 502 : 200).send(result);
  });
  app.get(base + "/sources/:id/runs", (req) => {
    auth.actor(req);
    const { id } = validateIdParams(req.params);
    return runKnowledge(
      runtime,
      Effect.flatMap(Sources, (s) => s.runs(userId, id)),
    );
  });
  app.post(base + "/imports", async (req, res) => {
    auth.owner(req);
    const input = validateImport(req.body);
    const result = await runKnowledge(
      runtime,
      Effect.flatMap(Sources, (s) => s.importDocument(userId, input)),
    );
    return res.code(result.change === "unchanged" ? 200 : 201).send(result);
  });
  app.get(base + "/documents", (req) => {
    auth.actor(req);
    const { limit } = validateDocumentQuery(req.query);
    return runKnowledge(
      runtime,
      Effect.flatMap(Sources, (s) => s.documents(userId, limit)),
    );
  });
  app.get(base + "/documents/:id/versions", (req) => {
    auth.actor(req);
    const { id } = validateIdParams(req.params);
    return runKnowledge(
      runtime,
      Effect.flatMap(Sources, (s) => s.versions(userId, id)),
    );
  });
  app.post(base + "/discovery/search", (req) => {
    auth.actor(req);
    const query = validateDiscoveryQuery(req.body);
    return runKnowledge(
      runtime,
      Effect.flatMap(Discovery, (s) => s.search(userId, query)),
    );
  });
}
