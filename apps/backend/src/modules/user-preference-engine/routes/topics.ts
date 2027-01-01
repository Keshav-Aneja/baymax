import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { Effect } from "effect";
import { TopicInput } from "@baymax/contracts/user-preference-engine";
import { Topics } from "@baymax/user-preference-engine/services";
import { required, run } from "../http/errors.ts";
import type { RouteContext } from "../route-context.ts";

export function registerTopics(
  app: FastifyInstance,
  { runtime, auth }: RouteContext,
): void {
  app.get("/api/v1/topics", (req) => {
    auth.actor(req);
    return run(
      runtime,
      Effect.flatMap(Topics, (s) => s.list()),
    );
  });
  app.post("/api/v1/topics", async (req, res) => {
    auth.owner(req);
    const topic = TopicInput.parse(req.body);
    return res.code(201).send(
      await run(
        runtime,
        Effect.flatMap(Topics, (s) => s.add(topic)),
      ),
    );
  });
  app.get("/api/v1/topics/resolve", async (req) => {
    auth.actor(req);
    const { q } = z.object({ q: z.string().min(1).max(1000) }).parse(req.query);
    return required(
      await run(
        runtime,
        Effect.flatMap(Topics, (s) => s.resolve(q)),
      ),
      "Topic not found",
    );
  });
}
