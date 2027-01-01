import Fastify from "fastify";
import { ZodError } from "zod";
import { contractVersion } from "@baymax/contracts";
import { DomainError } from "@baymax/user-intelligence/errors";
import type { AppRuntime } from "./bootstrap/runtime.ts";
import { createAuth, type ServerConfig } from "./http/auth.ts";
import { statusByKind } from "./http/errors.ts";
import { registerTopics } from "./http/routes/topics.ts";
import { registerPreferences } from "./http/routes/preferences.ts";
import { registerAssessments } from "./http/routes/assessments.ts";
import { registerEvents } from "./http/routes/events.ts";
import { registerProfiles } from "./http/routes/profiles.ts";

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
      return res.code(400).send({
        error: "Invalid request",
        issues: error.issues.map((i) => ({
          path: i.path,
          message: i.message,
        })),
      });
    if (error instanceof DomainError)
      return res.code(statusByKind[error.kind]).send({ error: error.message });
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
  registerTopics(app, context);
  registerPreferences(app, context);
  registerAssessments(app, context);
  registerEvents(app, context);
  registerProfiles(app, context);
  return app;
}
