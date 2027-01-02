import { Effect, Either } from "effect";
import type { FastifyInstance } from "fastify";
import type { RouteContext } from "../../user-preference-engine/route-context.ts";
import {
  CurriculumDayParams,
  CurriculumDayRequest,
  CurriculumLessonApproval,
  CurriculumLessonParams,
  CurriculumLessonReadQuery,
} from "../http/curriculum-experience.validators.ts";
import {
  prepareCurriculumDay,
  draftCurriculumDay,
  reviewCurriculumDay,
  readCurriculumDayDraft,
} from "../adapters/curriculum-experience.service.ts";
export function registerCurriculumExperience(
  app: FastifyInstance,
  { runtime, auth, userId }: RouteContext,
) {
  const base = "/api/v1/learning/curricula/:id/lessons";
  app.post(base + "/prepare", async (req) => {
    auth.owner(req);
    const { id } = CurriculumDayParams.parse(req.params);
    const input = CurriculumDayRequest.parse(req.body);
    const result = await runtime.runPromise(
      Effect.either(prepareCurriculumDay(userId, id, input)),
    );
    if (Either.isLeft(result)) throw result.left;
    return result.right;
  });
  app.post(base + "/draft", async (req) => {
    auth.owner(req);
    const { id } = CurriculumDayParams.parse(req.params);
    const input = CurriculumDayRequest.parse(req.body);
    const result = await runtime.runPromise(
      Effect.either(draftCurriculumDay(userId, id, input)),
    );
    if (Either.isLeft(result)) throw result.left;
    return result.right;
  });
  app.post(base + "/:ordinal/approve", async (req) => {
    auth.owner(req);
    const { id, ordinal } = CurriculumLessonParams.parse(req.params);
    const input = CurriculumLessonApproval.parse(req.body);
    const result = await runtime.runPromise(
      Effect.either(reviewCurriculumDay(userId, id, ordinal, input)),
    );
    if (Either.isLeft(result)) throw result.left;
    return result.right;
  });
  app.get(base + "/:ordinal", async (req) => {
    auth.owner(req);
    const { id, ordinal } = CurriculumLessonParams.parse(req.params);
    const { runId, unitId } = CurriculumLessonReadQuery.parse(req.query);
    const result = await runtime.runPromise(
      Effect.either(readCurriculumDayDraft(userId, id, ordinal, runId, unitId)),
    );
    if (Either.isLeft(result)) throw result.left;
    return result.right;
  });
}
