import { Effect, Either } from "effect";
import type { ResearchError } from "@baymax/research-curation-engine/errors";
import type {
  AdvancedVerification,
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
import type { AppRuntime } from "../../../bootstrap/runtime.ts";
export const researchStatus: Record<ResearchError["kind"], number> = {
  InvalidInput: 400,
  NotFound: 404,
  Conflict: 409,
  StorageFailure: 500,
};
export async function runResearch<A>(
  runtime: AppRuntime,
  effect: Effect.Effect<
    A,
    ResearchError,
    | AdvancedVerification
    | CandidateRanking
    | ResearchRuns
    | InvestigationEngine
    | EvidenceEngine
    | SynthesisEngine
    | GapResolution
    | Curator
    | ResearchMemory
    | ResearchOrchestration
    | ResearchHandoffGate
    | LessonHandoffGate
  >,
): Promise<A> {
  const result = await runtime.runPromise(Effect.either(effect));
  if (Either.isLeft(result)) throw result.left;
  return result.right;
}
