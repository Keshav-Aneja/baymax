import { Effect } from "effect";
import type { FastifyInstance } from "fastify";
import type { RouteContext } from "../../user-preference-engine/route-context.ts";
import { FullTextAcquisition } from "@baymax/knowledge-opportunity-engine/services";
import { runKnowledge } from "./errors.ts";
import {
  validateAcquisition,
  validateExtractionParams,
} from "./acquisition.validators.ts";
export function registerAcquisition(
  app: FastifyInstance,
  { runtime, auth, userId }: RouteContext,
) {
  const base = "/api/v1/knowledge/acquisition";
  app.get(base + "/capabilities", (req) => {
    auth.actor(req);
    return runKnowledge(
      runtime,
      Effect.flatMap(FullTextAcquisition, (a) => a.capabilities()),
    );
  });
  app.get(base + "/artifacts/:id/:version", async (req, res) => {
    auth.owner(req);
    const { id, version } = validateExtractionParams(req.params);
    const artifact = await runKnowledge(
      runtime,
      Effect.flatMap(FullTextAcquisition, (a) =>
        a.artifact(userId, id, version),
      ),
    );
    return artifact
      ? res.send(artifact)
      : res.code(404).send({ error: "Extraction not found" });
  });
  app.post(base + "/execute", (req) => {
    auth.owner(req);
    const input = validateAcquisition(req.body);
    return runKnowledge(
      runtime,
      Effect.flatMap(FullTextAcquisition, (a) => a.run(userId, input)),
    );
  });
}
