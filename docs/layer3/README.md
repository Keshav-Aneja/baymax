# Layer 3: Research & Curation Intelligence

Layer 3 converts current eligible opportunities from Layer 2 into evidence-backed knowledge packages for Layer 4. Research is about the underlying knowledge, not URL summaries.

## Phase 1 — Research foundation and candidate ranking

Rank by relevance, novelty, learning value, preliminary evidence, transferability, practical value and discovery recency. Defaults vary across mastery, awareness, exploration, practical and revision modes; optional custom weights are normalized. Explicit exclusions, ineligible or expired opportunities and missing source evidence cannot be overridden by score.

Each ranking batch stores profile version, algorithm version, inputs, component scores and reasons. It reserves document, iteration, token and cost limits per pending research run. Zero tokens/cost means no external model budget. Open runs suppress duplicate allocations. Cancellation retains the record. See ADR 0012. Retrieval, research briefs and model execution belong to Phase 2. The initial deterministic fixture evaluation validates ranking policies and budget accounting, not real-world learning quality.

API:
- POST /api/v1/research/rank (owner only)
- GET /api/v1/research/rankings
- GET /api/v1/research/runs
- POST /api/v1/research/runs/:id/cancel (owner only)

Remaining phases: deep research infrastructure; claims/atoms/evidence; cross-source synthesis; adaptive gap resolution; personalized curation; cumulative memory; operational orchestration and evaluation.

## Phase 2 — Deep research infrastructure

Owner-initiated research uses a persisted brief, a validated acyclic question graph and versioned, scoped Layer 2 corpus retrieval. Up to two independent questions execute concurrently; each new question reserves its document and iteration quota before retrieval. Successful, failed, and unresolved question outcomes are checkpointed. Interrupted work resumes from persisted checkpoints; a durable lease prevents concurrent execution and stale workers cannot commit. A changed learner context or no-longer-qualified opportunity blocks the run. Retrieved material reaches `analyzing`, not `completed`; later phases verify claims.

The default planner is deterministic and no provider is contacted. Model planning uses the shared AgentClient only with `useModel: true`, a positive token allocation and explicitly configured input/output tariffs (`BAYMAX_RESEARCH_INPUT_MICROS_PER_MILLION`, `BAYMAX_RESEARCH_OUTPUT_MICROS_PER_MILLION` in USD micros per million tokens). The planner reserves a conservative byte-based input token bound plus a provider output cap and configured tariff estimate before one call. Invalid graphs, provider failure or exhausted budgets use the deterministic fallback; a reserved interrupted model call is not repeated. These are conservative local reservations, not verified provider billing. No arbitrary web acquisition, paywall bypass, or new source scraping is introduced. Source descriptions are permitted metadata, not verified facts.

- POST /api/v1/research/runs/:id/investigate (owner only)
- GET /api/v1/research/runs/:id/investigation
