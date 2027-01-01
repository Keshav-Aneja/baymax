import type { FastifyInstance } from "fastify";
import type { RouteContext } from "./route-context.ts";
import { registerTopics } from "./routes/topics.ts";
import { registerPreferences } from "./routes/preferences.ts";
import { registerAssessments } from "./routes/assessments.ts";
import { registerEvents } from "./routes/events.ts";
import { registerProfiles } from "./routes/profiles.ts";

export function registerUserPreferenceEngine(
  app: FastifyInstance,
  context: RouteContext,
): void {
  registerTopics(app, context);
  registerPreferences(app, context);
  registerAssessments(app, context);
  registerEvents(app, context);
  registerProfiles(app, context);
}
