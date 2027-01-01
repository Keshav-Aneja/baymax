import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { Effect } from "effect";
import { Profiles } from "@baymax/user-preference-engine/services";
import { run } from "../http/errors.ts";
import type { RouteContext } from "../route-context.ts";

export function registerProfiles(
  app: FastifyInstance,
  { runtime, auth, userId }: RouteContext,
): void {
  app.get("/api/v1/profile/versions", (req) => {
    auth.actor(req);
    return run(
      runtime,
      Effect.flatMap(Profiles, (s) => s.versions(userId)),
    );
  });
  app.get("/api/v1/context/compact", (req) => {
    auth.actor(req);
    const { version, limit } = z
      .object({
        version: z.coerce.number().int().nonnegative().optional(),
        limit: z.coerce.number().int().min(1).max(50).default(10),
      })
      .parse(req.query);
    return run(
      runtime,
      Effect.flatMap(Profiles, (s) => s.compact(userId, limit, version)),
    );
  });
  app.get("/api/v1/context", (req) => {
    auth.actor(req);
    const { version } = z
      .object({ version: z.coerce.number().int().nonnegative().optional() })
      .parse(req.query);
    return run(
      runtime,
      Effect.flatMap(Profiles, (s) => s.context(userId, version)),
    );
  });
}
