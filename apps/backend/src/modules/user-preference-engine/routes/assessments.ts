import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { Effect } from "effect";
import {
  AssessmentQuestion,
  Id,
  IsoTime,
} from "@baymax/contracts/user-preference-engine";
import { Assessments } from "@baymax/user-preference-engine/services";
import { run } from "../http/errors.ts";
import type { RouteContext } from "../route-context.ts";

export function registerAssessments(
  app: FastifyInstance,
  { runtime, auth, userId }: RouteContext,
): void {
  app.post("/api/v1/assessments/questions", async (req, res) => {
    auth.owner(req);
    const input = AssessmentQuestion.parse(req.body);
    const { id, conceptId } = await run(
      runtime,
      Effect.flatMap(Assessments, (s) => s.add(userId, input)),
    );
    return res.code(201).send({ id, conceptId });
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
    const body = z
      .object({
        id: Id,
        occurredAt: IsoTime,
        questionId: Id,
        choiceIndex: z.number().int().min(0).max(5),
      })
      .strict()
      .parse(req.body);
    const result = await run(
      runtime,
      Effect.flatMap(Assessments, (s) =>
        s.answer(userId, { ...body, type: "assessment.answered" }),
      ),
    );
    return res.code(result.duplicate ? 200 : 201).send(result);
  });
}
