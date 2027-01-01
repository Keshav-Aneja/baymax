import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { Effect } from "effect";
import { EventInput, Id } from "@baymax/contracts/user-preference-engine";
import { Events } from "@baymax/user-preference-engine/services";
import { required, run } from "../http/errors.ts";
import type { RouteContext } from "../route-context.ts";

export function registerEvents(
  app: FastifyInstance,
  { runtime, auth, userId }: RouteContext,
): void {
  app.post("/api/v1/events", async (req, res) => {
    const actor = auth.actor(req);
    const event = EventInput.parse(req.body);
    const result = await run(
      runtime,
      Effect.flatMap(Events, (s) => s.record(userId, actor, event)),
    );
    return res.code(result.duplicate ? 200 : 201).send(result);
  });
  app.get("/api/v1/evidence", (req) => {
    auth.actor(req);
    const { limit } = z
      .object({ limit: z.coerce.number().int().min(1).max(500).default(100) })
      .parse(req.query);
    return run(
      runtime,
      Effect.flatMap(Events, (s) => s.evidence(userId, limit)),
    );
  });
  app.get("/api/v1/evidence/:id", async (req) => {
    auth.actor(req);
    const { id } = z.object({ id: Id }).parse(req.params);
    return required(
      await run(
        runtime,
        Effect.flatMap(Events, (s) => s.find(userId, id)),
      ),
      "Evidence not found",
    );
  });
}
