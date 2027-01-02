import { Effect } from "effect";
import type { FastifyInstance } from "fastify";
import {
  CandidateRanking,
  ResearchRuns,
  InvestigationEngine,
  EvidenceEngine,
  SynthesisEngine,
  GapResolution,
  Curator,
  ResearchMemory,
  ResearchOrchestration,
  ResearchHandoffGate,
  LessonHandoffGate,
} from "@baymax/research-curation-engine/services";
import {
  validateRankRequest,
  validateRunParams,
  validateInvestigation,
  validateEvidence,
  validateSynthesis,
  validateGapResolution,
  validateCuration,
  validateMemorySearch,
  validateResearchCycle,
  validateResearchFeedback,
  validateLessonHandoff,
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
  app.get(base + "/runs/:id/investigation", (req) => {
    auth.actor(req);
    const { id } = validateRunParams(req.params);
    return runResearch(
      runtime,
      Effect.flatMap(InvestigationEngine, (service) =>
        service.inspect(userId, id),
      ),
    );
  });
  app.post(base + "/runs/:id/investigate", (req) => {
    auth.owner(req);
    const { id } = validateRunParams(req.params);
    const input = validateInvestigation(req.body);
    return runResearch(
      runtime,
      Effect.flatMap(InvestigationEngine, (service) =>
        service.execute(userId, id, input),
      ),
    );
  });
  app.get(base + "/runs/:id/evidence", (req) => {
    auth.actor(req);
    const { id } = validateRunParams(req.params);
    return runResearch(
      runtime,
      Effect.flatMap(EvidenceEngine, (service) => service.inspect(userId, id)),
    );
  });
  app.post(base + "/runs/:id/evidence", (req) => {
    auth.owner(req);
    const { id } = validateRunParams(req.params);
    const input = validateEvidence(req.body);
    return runResearch(
      runtime,
      Effect.flatMap(EvidenceEngine, (service) =>
        service.evaluate(userId, id, input),
      ),
    );
  });
  app.get(base + "/runs/:id/synthesis", (req) => {
    auth.actor(req);
    const { id } = validateRunParams(req.params);
    return runResearch(
      runtime,
      Effect.flatMap(SynthesisEngine, (service) => service.inspect(userId, id)),
    );
  });
  app.post(base + "/runs/:id/synthesis", (req) => {
    auth.owner(req);
    const { id } = validateRunParams(req.params);
    const input = validateSynthesis(req.body);
    return runResearch(
      runtime,
      Effect.flatMap(SynthesisEngine, (service) =>
        service.build(userId, id, input),
      ),
    );
  });
  app.get(base + "/runs/:id/gaps", (req) => {
    auth.actor(req);
    const { id } = validateRunParams(req.params);
    return runResearch(
      runtime,
      Effect.flatMap(GapResolution, (service) => service.inspect(userId, id)),
    );
  });
  app.post(base + "/runs/:id/gaps/observation-preview", (req) => {
    auth.owner(req);
    const { id } = validateRunParams(req.params);
    const input = validateGapResolution(req.body ?? {});
    return runResearch(
      runtime,
      Effect.flatMap(GapResolution, (service) =>
        service.previewObservation(userId, id, input),
      ),
    );
  });
  app.post(base + "/runs/:id/gaps", (req) => {
    auth.owner(req);
    const { id } = validateRunParams(req.params);
    const input = validateGapResolution(req.body);
    return runResearch(
      runtime,
      Effect.flatMap(GapResolution, (service) =>
        service.resolve(userId, id, input),
      ),
    );
  });
  app.post(base + "/runs/:id/lesson-handoff", (req) => {
    auth.owner(req);
    const { id } = validateRunParams(req.params);
    validateLessonHandoff(req.body);
    return runResearch(
      runtime,
      Effect.flatMap(LessonHandoffGate, (service) =>
        service.validate(userId, id),
      ),
    );
  });
  app.get(base + "/runs/:id/package", (req) => {
    auth.actor(req);
    const { id } = validateRunParams(req.params);
    return runResearch(
      runtime,
      Effect.flatMap(Curator, (service) => service.inspect(userId, id)),
    );
  });
  app.post(base + "/curate", (req) => {
    auth.owner(req);
    const input = validateCuration(req.body);
    return runResearch(
      runtime,
      Effect.flatMap(Curator, (service) => service.curate(userId, input)),
    );
  });
  app.post(base + "/memory/search", (req) => {
    auth.owner(req);
    const input = validateMemorySearch(req.body);
    return runResearch(
      runtime,
      Effect.flatMap(ResearchMemory, (service) =>
        service.search(userId, input),
      ),
    );
  });
  app.post(base + "/runs/:id/freshness", (req) => {
    auth.owner(req);
    const { id } = validateRunParams(req.params);
    return runResearch(
      runtime,
      Effect.flatMap(ResearchMemory, (service) =>
        service.checkPackage(userId, id),
      ),
    );
  });
  app.post(base + "/cycles", (req) => {
    auth.owner(req);
    const input = validateResearchCycle(req.body);
    return runResearch(
      runtime,
      Effect.flatMap(ResearchOrchestration, (service) =>
        service.run(userId, input),
      ),
    );
  });
  app.get(base + "/cycles", (req) => {
    auth.actor(req);
    return runResearch(
      runtime,
      Effect.flatMap(ResearchOrchestration, (service) =>
        service.cycles(userId),
      ),
    );
  });
  app.post(base + "/runs/:id/handoff", (req) => {
    auth.owner(req);
    const { id } = validateRunParams(req.params);
    return runResearch(
      runtime,
      Effect.flatMap(ResearchHandoffGate, (service) =>
        service.validate(userId, id),
      ),
    );
  });
  app.post(base + "/feedback", (req) => {
    auth.owner(req);
    const input = validateResearchFeedback(req.body);
    return runResearch(
      runtime,
      Effect.flatMap(ResearchOrchestration, (service) =>
        service.feedback(userId, input),
      ),
    );
  });
  app.get(base + "/evaluation", (req) => {
    auth.actor(req);
    return runResearch(
      runtime,
      Effect.flatMap(ResearchOrchestration, (service) =>
        service.evaluation(userId),
      ),
    );
  });
}
