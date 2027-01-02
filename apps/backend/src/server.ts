import { registerCurriculumProgression } from "./modules/learning-sessions/routes/curriculum-progression.routes.ts";
import { registerCurriculumExperience } from "./modules/learning-sessions/routes/curriculum-experience.routes.ts";
import { registerVerification } from "./modules/research-curation/routes/verification.routes.ts";
import { LearningSessionError } from "@baymax/learning-session-engine/errors";
import { learningStatus } from "./modules/learning-sessions/http/errors.ts";
import { registerLearningSessions } from "./modules/learning-sessions/routes/sessions.routes.ts";
import { ResearchError } from "@baymax/research-curation-engine/errors";
import { researchStatus } from "./modules/research-curation/http/errors.ts";
import { registerResearchRanking } from "./modules/research-curation/routes/ranking.routes.ts";
import { registerKnowledgeOpportunities } from "./modules/knowledge-opportunities/index.ts";
import { OpportunityError } from "@baymax/knowledge-opportunity-engine/errors";
import { opportunityStatus } from "./modules/knowledge-opportunities/http/errors.ts";
import Fastify from "fastify";
import { registerUserPreferenceEngine } from "./modules/user-preference-engine/index.ts";
import { ZodError } from "zod";
import { toInvalidRequest } from "./modules/user-preference-engine/http/request.mappers.ts";
import { contractVersion } from "@baymax/contracts/user-preference-engine";
import { DomainError } from "@baymax/user-preference-engine/errors";
import type { AppRuntime } from "./bootstrap/runtime.ts";
import {
  createAuth,
  type ServerConfig,
} from "./modules/user-preference-engine/http/auth.ts";
import { statusByKind } from "./modules/user-preference-engine/http/errors.ts";

export function createServer(runtime: AppRuntime, config: ServerConfig) {
  const auth = createAuth(config);
  const app = Fastify({ logger: false, bodyLimit: 64 * 1024 });
  app.addHook("onSend", async (_req, res, payload) => {
    res
      .header("Cache-Control", "no-store")
      .header("X-Content-Type-Options", "nosniff");
    return payload;
  });
  app.setErrorHandler((error, req, res) => {
    if (error instanceof ZodError)
      return res.code(400).send(toInvalidRequest(error));
    if (error instanceof DomainError)
      return res.code(statusByKind[error.kind]).send({ error: error.message });
    if (error instanceof LearningSessionError)
      return res
        .code(learningStatus[error.kind])
        .send({ error: error.message });
    if (error instanceof ResearchError)
      return res
        .code(researchStatus[error.kind])
        .send({ error: error.message });
    if (error instanceof OpportunityError)
      return res
        .code(opportunityStatus[error.kind])
        .send({ error: error.message });
    const status =
      typeof error === "object" &&
      error !== null &&
      "statusCode" in error &&
      typeof error.statusCode === "number"
        ? error.statusCode
        : undefined;
    if (status && status >= 400 && status < 500)
      return res.code(status).send({ error: "Invalid HTTP request" });
    req.log.error({ err: error, requestId: req.id }, "Request failed");
    return res.code(500).send({ error: "Internal server error" });
  });
  const context = { runtime, auth, userId: config.userId };
  app.get("/api/health", () => ({ status: "ok", contractVersion }));
  registerUserPreferenceEngine(app, context);
  registerKnowledgeOpportunities(app, context);
  registerResearchRanking(app, context);
  registerVerification(app, context);
  registerLearningSessions(app, context);
  registerCurriculumExperience(app, context);
  registerCurriculumProgression(app, context);
  return app;
}
