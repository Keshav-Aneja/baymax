import { Effect } from "effect";
import { GithubDocumentResult } from "@baymax/contracts/knowledge-opportunities/session-research";
import { GithubDocumentAcquisition } from "@baymax/knowledge-opportunity-engine/github-document-acquisition";
import type { FastifyInstance } from "fastify";
import type { RouteContext } from "../../user-preference-engine/route-context.ts";
import {
  executeSessionResearch,
  prepareSessionResearch,
} from "@baymax/knowledge-opportunity-engine/session-research";
import { runKnowledge } from "./errors.ts";
import {
  validateGithubDocumentRequest,
  validateGithubRawDocumentRequest,
  validateSessionResearchApproval,
  validateSessionResearchRequest,
} from "./session-research.validators.ts";

export function registerSessionResearch(
  app: FastifyInstance,
  { runtime, auth, userId }: RouteContext,
) {
  const base = "/api/v1/knowledge/session-research";
  app.post(base + "/github-raw-document", (req) => {
    auth.owner(req);
    const input = validateGithubRawDocumentRequest(req.body);
    return runKnowledge(
      runtime,
      Effect.flatMap(GithubDocumentAcquisition, (service) =>
        service.runRaw(userId, input),
      ).pipe(Effect.map((output) => GithubDocumentResult.parse(output))),
    );
  });
  app.post(base + "/github-document", (req) => {
    auth.owner(req);
    const input = validateGithubDocumentRequest(req.body);
    return runKnowledge(
      runtime,
      Effect.flatMap(GithubDocumentAcquisition, (service) =>
        service.run(userId, input),
      ).pipe(Effect.map((output) => GithubDocumentResult.parse(output))),
    );
  });
  app.post(base + "/prepare", (req) => {
    auth.owner(req);
    return runKnowledge(
      runtime,
      prepareSessionResearch(userId, validateSessionResearchRequest(req.body)),
    );
  });
  app.post(base + "/execute", (req) => {
    auth.owner(req);
    return runKnowledge(
      runtime,
      executeSessionResearch(userId, validateSessionResearchApproval(req.body)),
    );
  });
}
