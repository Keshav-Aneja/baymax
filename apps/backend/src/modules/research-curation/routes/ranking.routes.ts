import { Effect } from "effect";
import type { FastifyInstance } from "fastify";
import {
  CandidateRanking,
  ResearchRuns,
} from "@baymax/research-curation-engine/services";
import {
  validateRankRequest,
  validateRunParams,
} from "../http/request.validators.ts";
import { runResearch } from "../http/errors.ts";
import type { AppRuntime } from "../../../bootstrap/runtime.ts";
import type { createAuth } from "../../user-preference-engine/http/auth.ts";
type Context = {
  runtime: AppRuntime;
  auth: ReturnType<typeof createAuth>;
  userId: string;
};
export function registerResearchRanking(
  app: FastifyInstance,
  { runtime, auth, userId }: Context,
) {
  const base = "/api/v1/research";
  app.post(base + "/rank", (req) => {
    auth.owner(req);
    const input = validateRankRequest(req.body);
    return runResearch(
      runtime,
      Effect.flatMap(CandidateRanking, (service) =>
        service.rank(userId, input),
      ),
    );
  });
  app.get(base + "/rankings", (req) => {
    auth.actor(req);
    return runResearch(
      runtime,
      Effect.flatMap(CandidateRanking, (service) => service.batches(userId)),
    );
  });
  app.get(base + "/runs", (req) => {
    auth.actor(req);
    return runResearch(
      runtime,
      Effect.flatMap(ResearchRuns, (service) => service.list(userId)),
    );
  });
  app.post(base + "/runs/:id/cancel", (req) => {
    auth.owner(req);
    const { id } = validateRunParams(req.params);
    return runResearch(
      runtime,
      Effect.flatMap(ResearchRuns, (service) => service.cancel(userId, id)),
    );
  });
}
