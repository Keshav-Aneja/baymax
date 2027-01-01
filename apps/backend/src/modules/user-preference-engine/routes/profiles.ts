import {
  validateContextQuery,
  validateCompactQuery,
} from "../http/request.validators.ts";
import type { FastifyInstance } from "fastify";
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
    const { version, limit } = validateCompactQuery(req.query);
    return run(
      runtime,
      Effect.flatMap(Profiles, (s) => s.compact(userId, limit, version)),
    );
  });
  app.get("/api/v1/context", (req) => {
    auth.actor(req);
    const { version } = validateContextQuery(req.query);
    return run(
      runtime,
      Effect.flatMap(Profiles, (s) => s.context(userId, version)),
    );
  });
}
