import {
  validateEventBody,
  validateEvidenceQuery,
  validateEvidenceParams,
} from "../http/request.validators.ts";
import type { FastifyInstance } from "fastify";
import { Effect } from "effect";
import { Events } from "@baymax/user-preference-engine/services";
import { required, run } from "../http/errors.ts";
import type { RouteContext } from "../route-context.ts";

export function registerEvents(
  app: FastifyInstance,
  { runtime, auth, userId }: RouteContext,
): void {
  app.post("/api/v1/events", async (req, res) => {
    const actor = auth.actor(req);
    const event = validateEventBody(req.body);
    const result = await run(
      runtime,
      Effect.flatMap(Events, (s) => s.record(userId, actor, event)),
    );
    return res.code(result.duplicate ? 200 : 201).send(result);
  });
  app.get("/api/v1/evidence", (req) => {
    auth.actor(req);
    const { limit } = validateEvidenceQuery(req.query);
    return run(
      runtime,
      Effect.flatMap(Events, (s) => s.evidence(userId, limit)),
    );
  });
  app.get("/api/v1/evidence/:id", async (req) => {
    auth.actor(req);
    const { id } = validateEvidenceParams(req.params);
    return required(
      await run(
        runtime,
        Effect.flatMap(Events, (s) => s.find(userId, id)),
      ),
      "Evidence not found",
    );
  });
}
