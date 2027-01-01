import { Effect } from "effect";
import type { FastifyInstance } from "fastify";
import type { RouteContext } from "../../user-preference-engine/route-context.ts";
import { Materials, Sessions } from "@baymax/learning-session-engine/services";
import {
  MaterialReceipt,
  LearningOffer,
  SessionView,
  SessionEventReceipt,
  ResultReceipt,
} from "@baymax/contracts/learning-sessions";
import { runLearning } from "../http/errors.ts";
import {
  validateMaterial,
  validateNext,
  validateOpen,
  validateEvent,
  validateResult,
  validateSessionParams,
} from "../http/request.validators.ts";
export function registerLearningSessions(
  app: FastifyInstance,
  { runtime, auth, userId }: RouteContext,
) {
  const base = "/api/v1/learning";
  app.get(base + "/capability", (req) => {
    auth.owner(req);
    return runLearning(
      runtime,
      Effect.flatMap(Sessions, (s) => s.capability()),
    );
  });
  app.post(base + "/materials", async (req) => {
    auth.owner(req);
    const material = validateMaterial(req.body);
    return MaterialReceipt.parse(
      await runLearning(
        runtime,
        Effect.flatMap(Materials, (s) => s.add(userId, material)),
      ),
    );
  });
  app.post(base + "/next", async (req) => {
    auth.owner(req);
    const input = validateNext(req.body);
    return LearningOffer.parse(
      await runLearning(
        runtime,
        Effect.flatMap(Sessions, (s) => s.next(userId, input)),
      ),
    );
  });
  app.post(base + "/sessions", async (req) => {
    auth.owner(req);
    const input = validateOpen(req.body);
    return SessionView.parse(
      await runLearning(
        runtime,
        Effect.flatMap(Sessions, (s) => s.open(userId, input)),
      ),
    );
  });
  app.post(base + "/sessions/:id/events", async (req) => {
    auth.owner(req);
    const { id } = validateSessionParams(req.params),
      input = validateEvent(req.body);
    return SessionEventReceipt.parse(
      await runLearning(
        runtime,
        Effect.flatMap(Sessions, (s) => s.event(userId, id, input)),
      ),
    );
  });
  app.post(base + "/sessions/:id/result", async (req) => {
    auth.owner(req);
    const { id } = validateSessionParams(req.params),
      input = validateResult(req.body);
    return ResultReceipt.parse(
      await runLearning(
        runtime,
        Effect.flatMap(Sessions, (s) => s.result(userId, id, input.eventId)),
      ),
    );
  });
}
