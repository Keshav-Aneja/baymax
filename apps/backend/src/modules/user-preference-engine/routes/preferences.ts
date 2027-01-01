import { toPreferenceCapabilities } from "../http/request.mappers.ts";
import { validateInterpretBody } from "../http/request.validators.ts";
import type { FastifyInstance } from "fastify";
import { Effect } from "effect";
import { Preferences } from "@baymax/user-preference-engine/services";
import { run } from "../http/errors.ts";
import type { RouteContext } from "../route-context.ts";

export function registerPreferences(
  app: FastifyInstance,
  { runtime, auth, userId }: RouteContext,
): void {
  app.get("/api/v1/preferences/capabilities", (req) => {
    auth.owner(req);
    return run(
      runtime,
      Effect.map(Preferences, (s) =>
        toPreferenceCapabilities(s.modelAvailable),
      ),
    );
  });
  app.post("/api/v1/preferences/interpret", (req) => {
    auth.owner(req);
    const { input, useModel } = validateInterpretBody(req.body);
    return run(
      runtime,
      Effect.flatMap(Preferences, (s) => s.interpret(userId, input, useModel)),
    );
  });
}
