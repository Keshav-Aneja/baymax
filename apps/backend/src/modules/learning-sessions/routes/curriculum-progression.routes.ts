import { Effect, Either } from "effect";
import type { FastifyInstance } from "fastify";
import type { Auth } from "../../user-preference-engine/http/auth.ts";
import type { LearningSessionError } from "@baymax/learning-session-engine/errors";
import { FreeResponses } from "@baymax/learning-session-engine/free-response-service";
import { CurriculumProgression } from "@baymax/learning-session-engine/progression-service";
import {
  FreeResponseSubmission,
  FreeResponseAdviceRequest,
  FreeResponseReviewRequest,
} from "@baymax/contracts/learning-sessions/free-response";
import { ProgressionApplyRequest } from "@baymax/contracts/learning-sessions/progression";
import {
  CurriculumProgressionParams,
  ProgressionApplyParams,
  CurriculumAttemptParams,
} from "../http/curriculum-progression.validators.ts";

type Needs = FreeResponses | CurriculumProgression;
interface ProgressionRouteContext {
  readonly auth: Auth;
  readonly userId: string;
  readonly runtime: {
    runPromise<A, E>(operation: Effect.Effect<A, E, Needs>): Promise<A>;
  };
}
export function registerCurriculumProgression(
  app: FastifyInstance,
  { runtime, auth, userId }: ProgressionRouteContext,
) {
  const run = async <A>(
    operation: Effect.Effect<A, LearningSessionError, Needs>,
  ) => {
    const result = await runtime.runPromise(Effect.either(operation));
    if (Either.isLeft(result)) throw result.left;
    return result.right;
  };
  const curricula = "/api/v1/learning/curricula/:id";
  const attempts = "/api/v1/learning/attempts/:id";
  app.post(curricula + "/attempts", (req) => {
    auth.owner(req);
    const { id } = CurriculumProgressionParams.parse(req.params);
    const input = FreeResponseSubmission.parse(req.body);
    return run(
      Effect.flatMap(FreeResponses, (service) =>
        service.submit(userId, id, input),
      ),
    );
  });
  app.get(attempts, (req) => {
    auth.owner(req);
    const { id } = CurriculumAttemptParams.parse(req.params);
    return run(
      Effect.flatMap(FreeResponses, (service) => service.read(userId, id)),
    );
  });
  app.post(attempts + "/advice", (req) => {
    auth.owner(req);
    const { id } = CurriculumAttemptParams.parse(req.params);
    const input = FreeResponseAdviceRequest.parse(req.body);
    return run(
      Effect.flatMap(FreeResponses, (service) =>
        service.advise(userId, id, input),
      ),
    );
  });
  app.post(attempts + "/review", (req) => {
    auth.owner(req);
    const { id } = CurriculumAttemptParams.parse(req.params);
    const input = FreeResponseReviewRequest.parse(req.body);
    return run(
      Effect.flatMap(FreeResponses, (service) =>
        service.review(userId, id, input),
      ),
    );
  });
  app.post(curricula + "/progression", (req) => {
    auth.owner(req);
    const { id } = CurriculumProgressionParams.parse(req.params);
    return run(
      Effect.flatMap(CurriculumProgression, (service) =>
        service.recommend(userId, id),
      ),
    );
  });
  app.post(curricula + "/progression/:decisionId/apply", (req) => {
    auth.owner(req);
    const { id, decisionId } = ProgressionApplyParams.parse(req.params);
    const input = ProgressionApplyRequest.parse(req.body);
    return run(
      Effect.flatMap(CurriculumProgression, (service) =>
        service.apply(userId, id, decisionId, input),
      ),
    );
  });
}
