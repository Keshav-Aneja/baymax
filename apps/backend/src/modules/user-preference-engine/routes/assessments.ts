import {
  toAssessmentAnswerEvent,
  toQuestionCreated,
} from "../http/request.mappers.ts";
import {
  validateAssessmentQuestionBody,
  validateAssessmentAnswerBody,
} from "../http/request.validators.ts";
import type { FastifyInstance } from "fastify";
import { Effect } from "effect";
import { Assessments } from "@baymax/user-preference-engine/services";
import { run } from "../http/errors.ts";
import type { RouteContext } from "../route-context.ts";

export function registerAssessments(
  app: FastifyInstance,
  { runtime, auth, userId }: RouteContext,
): void {
  app.post("/api/v1/assessments/questions", async (req, res) => {
    auth.owner(req);
    const input = validateAssessmentQuestionBody(req.body);
    const question = await run(
      runtime,
      Effect.flatMap(Assessments, (s) => s.add(userId, input)),
    );
    return res.code(201).send(toQuestionCreated(question));
  });
  app.get("/api/v1/assessments/questions", (req) => {
    auth.owner(req);
    return run(
      runtime,
      Effect.flatMap(Assessments, (s) => s.list(userId)),
    );
  });
  app.post("/api/v1/assessments/answer", async (req, res) => {
    auth.owner(req);
    const body = validateAssessmentAnswerBody(req.body);
    const result = await run(
      runtime,
      Effect.flatMap(Assessments, (s) =>
        s.answer(userId, toAssessmentAnswerEvent(body)),
      ),
    );
    return res.code(result.duplicate ? 200 : 201).send(result);
  });
}
