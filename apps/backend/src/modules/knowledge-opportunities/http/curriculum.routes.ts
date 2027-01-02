import type { FastifyInstance } from "fastify";
import type { RouteContext } from "../../user-preference-engine/route-context.ts";
import { Effect } from "effect";
import { Curricula } from "@baymax/knowledge-opportunity-engine/curriculum-service";
import { runKnowledge } from "./errors.ts";
import {
  validateCurriculumRequest,
  validateCurriculumConfirmation,
  validateCurriculumBindDay,
  validateCurriculumBindEnvironment,
  validateCurriculumId,
  validateCurriculumRevision,
} from "./curriculum.validators.ts";

export function registerCurriculum(
  app: FastifyInstance,
  { runtime, auth, userId }: RouteContext,
): void {
  const base = "/api/v1/knowledge/curricula";
  app.post(base + "/draft", (req) => {
    auth.owner(req);
    const input = validateCurriculumRequest(req.body);
    return runKnowledge(
      runtime,
      Effect.flatMap(Curricula, (s) => s.draft(userId, input)),
    );
  });
  app.post(base + "/confirm", (req) => {
    auth.owner(req);
    const input = validateCurriculumConfirmation(req.body);
    return runKnowledge(
      runtime,
      Effect.flatMap(Curricula, (s) => s.confirm(userId, input)),
    );
  });
  app.post(base + "/:id/environment", (req) => {
    auth.owner(req);
    const { id } = validateCurriculumId(req.params);
    const input = validateCurriculumBindEnvironment(req.body);
    return runKnowledge(
      runtime,
      Effect.flatMap(Curricula, (s) => s.bindEnvironment(userId, id, input)),
    );
  });
  app.post(base + "/:id/bind-day", (req) => {
    auth.owner(req);
    const { id } = validateCurriculumId(req.params);
    const { expectedRevision, ordinal } = validateCurriculumBindDay(req.body);
    return runKnowledge(
      runtime,
      Effect.flatMap(Curricula, (s) =>
        s.bindDay(userId, id, expectedRevision, ordinal),
      ),
    );
  });
  app.get(base, (req) => {
    auth.owner(req);
    return runKnowledge(
      runtime,
      Effect.flatMap(Curricula, (s) => s.list(userId)),
    );
  });
  app.get(base + "/:id", (req) => {
    auth.owner(req);
    const { id } = validateCurriculumId(req.params);
    return runKnowledge(
      runtime,
      Effect.flatMap(Curricula, (s) => s.read(userId, id)),
    );
  });
  app.get(base + "/:id/revisions/:revision", (req) => {
    auth.owner(req);
    const { id, revision } = validateCurriculumRevision(req.params);
    return runKnowledge(
      runtime,
      Effect.flatMap(Curricula, (s) => s.read(userId, id, revision)),
    );
  });
}
