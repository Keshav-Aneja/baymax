import { Context } from "effect";

/**
 * Optional, in-process diagnostic observer. The runtime never installs one by
 * default. Batches contain opaque document/version identities and numeric
 * decisions only; no query, source text, learner ID, or provider payload.
 */
export type CandidateDecision = {
  readonly documentId: string;
  readonly version: number;
  readonly inputRank: number | null;
  readonly outputRank: number | null;
  readonly reason:
    | "selected"
    | "below-threshold"
    | "rank-cutoff"
    | "scope-excluded"
    | "not-examined-capacity"
    | "overlap"
    | "missing-provenance"
    | "topic-mismatch"
    | "previously-retrieved"
    | "already-present"
    | "version-unavailable"
    | "evidence-ineligible";
  readonly discoveryOnly: boolean | null;
  readonly hasDescription: boolean | null;
  readonly score?: number;
  readonly lexical?: {
    readonly fullText: boolean;
    readonly tokenCoverage: number;
    readonly titleSimilarity: number;
    readonly score: number;
  };
  readonly vectorScore?: number;
  readonly answerability?: {
    readonly potential: number;
    readonly subject: number;
    readonly relation: number;
    readonly requestedRole: number;
    readonly levelFit: number;
    readonly sourceFit: number;
    readonly baseScore: number;
  };
  readonly origin?: "search" | "memory" | "seed";
};

export interface DecisionBatch {
  readonly stage:
    | "discovery-rank"
    | "discovery-scope"
    | "opportunity-qualification"
    | "research-retrieval"
    | "research-pool";
  readonly limit: number;
  readonly entries: readonly CandidateDecision[];
}

export type DecisionObserver = (batch: DecisionBatch) => void;

export class DecisionDiagnostics extends Context.Tag(
  "@baymax/DecisionDiagnostics",
)<DecisionDiagnostics, DecisionObserver>() {}
