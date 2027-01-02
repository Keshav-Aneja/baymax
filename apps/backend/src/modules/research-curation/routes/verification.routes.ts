import type { FastifyInstance } from "fastify";
import { Effect } from "effect";
import { AdvancedVerification } from "@baymax/research-curation-engine/services";
import type { RouteContext } from "../../user-preference-engine/route-context.ts";
import { validateRunParams } from "../http/request.validators.ts";
import { validateVerification } from "../http/verification.validators.ts";
import { runResearch } from "../http/errors.ts";
export function registerVerification(
  app: FastifyInstance,
  { runtime, auth, userId }: RouteContext,
) {
  const path = "/api/v1/research/runs/:id/verification";
  app.post(path, (req) => {
    auth.owner(req);
    const { id } = validateRunParams(req.params),
      input = validateVerification(req.body);
    return runResearch(
      runtime,
      Effect.flatMap(AdvancedVerification, (s) => s.verify(userId, id, input)),
    );
  });
  app.get(path, (req) => {
    auth.owner(req);
    const { id } = validateRunParams(req.params);
    return runResearch(
      runtime,
      Effect.flatMap(AdvancedVerification, (s) => s.inspect(userId, id)),
    );
  });
}
