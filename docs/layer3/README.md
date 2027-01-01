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

Subsequent phases below extend this foundation through the Layer 4 handoff.

## Phase 2 — Deep research infrastructure

Owner-initiated research uses a persisted brief, a validated acyclic question graph and versioned, scoped Layer 2 corpus retrieval. Up to two independent questions execute concurrently; each new question reserves its document and iteration quota before retrieval. Successful, failed, and unresolved question outcomes are checkpointed. Interrupted work resumes from persisted checkpoints; a durable lease prevents concurrent execution and stale workers cannot commit. A changed learner context or no-longer-qualified opportunity blocks the run. Retrieved material reaches `analyzing`, not `completed`; later phases verify claims.

The default planner is deterministic and no provider is contacted. Model planning uses the shared AgentClient only with `useModel: true`, a positive token allocation and explicitly configured input/output tariffs (`BAYMAX_RESEARCH_INPUT_MICROS_PER_MILLION`, `BAYMAX_RESEARCH_OUTPUT_MICROS_PER_MILLION` in USD micros per million tokens). The planner reserves a conservative byte-based input token bound plus a provider output cap and configured tariff estimate before one call. Invalid graphs, provider failure or exhausted budgets use the deterministic fallback; a reserved interrupted model call is not repeated. These are conservative local reservations, not verified provider billing. No arbitrary web acquisition, paywall bypass, or new source scraping is introduced. Source descriptions are permitted metadata, not verified facts.

- POST /api/v1/research/runs/:id/investigate (owner only)
- GET /api/v1/research/runs/:id/investigation

## Phase 3 — Knowledge extraction and evidence intelligence

The Evidence Engine resolves every retrieved document against its visible current version and stores exact UTF-16 passage offsets, source IDs, document scope, version and source URL. It extracts source-reported claims, optionally accepting structured proposals from the shared model client under the remaining run budget. Unknown/quarantined passage citations invalidate model output; source text is never agent instruction. The deterministic evaluator recognizes exact source attribution, conservative explicit opposite polarity, and qualifiers. Duplicate wording does not count as independent corroboration. Unsupported paraphrases and fabricated citations cannot enter supported atoms. Opinions, hypotheses and disputes remain distinct. Source metadata does not prove general factual truth: evidence coverage measures supported exact attribution, not empirical verification. Every atom retains claim and evidence IDs, scope, limitations, difficulty and prerequisites. Research moves to synthesizing; no final package is produced.

## Phase 4 — Cross-source synthesis

Group equivalent wording using explicitly registered concept aliases while preserving numeric values, negation and scope. Align verified source-attribution records, distinguish reported agreement from competing interpretations, preserve complementary findings, and label inferred connections as questions rather than facts. Repeated identical wording never creates consensus. Optional model-assisted relationships must refer to existing claim IDs and remain provisional. A source-reported canonical synthesis is persisted with a reuse-scope label; personalized post-ranking is separately stored, recomputing configured weights from actual attribution coverage and observed atom yield rather than preliminary metadata. The run advances to checking_gaps; no final curation or teaching content is produced.

## Phase 5 — Adaptive gap resolution

Question reservations leave a bounded iteration available for adaptive research when possible. The gap engine prioritizes evidence, prerequisite, mechanism, contradiction, applicability, perspective and freshness questions using estimated value of information. It reserves remaining quotas before retrieving distinct current authorized corpus documents, persists follow-up evidence and records explicit unresolved or deferred findings. It stops at its budget, follow-up limit or lack of a useful eligible next question. Exact source evidence may support a bounded answer without establishing empirical truth. The report remains qualified or blocked, and the run advances to curating.

- POST /api/v1/research/runs/:id/gaps (owner only)
- GET /api/v1/research/runs/:id/gaps

## Phase 6 — Personalized curation

Curation combines one or more gap-reviewed runs into a versioned, evidence-qualified KnowledgePackage. It uses the current learner profile, focus, estimated learning time, knowledge mastery and recall dates. It excludes unsupported/conflicting assertions, unmet prerequisites and redundant or mastered material except for revision. Bounded round-robin selection balances opportunities; concepts precede techniques and applications. Packages retain exact claims, passages, source versions, intended learning objectives, relevant misconceptions, provenance, limitations, unresolved questions and explicit inclusion or exclusion decisions. PostgreSQL stores the package and run lifecycle atomically. Empty packages are blocked; the remaining opportunity bank is available for later work.

- POST /api/v1/research/curate (owner only; runIds, maxMinutes, optional mode)
- GET /api/v1/research/runs/:id/package

## Phase 7 — Cumulative memory and freshness

Qualified curation saves reusable source-described assertions and immutable evidence versions. Public records contain neutral source material only; private records are limited to the owning learner. Full-text matching and exact fingerprints support bounded reuse without unverified semantic embeddings. Future research re-resolves remembered document versions and access through Layer 2, prioritizes at most one remembered source and records reuse, then repeats evidence evaluation. Expired or revised records cannot seed retrieval. Searching refreshes state labels and retains private historical records. Package checks compare current learner profile and each passage against authorized source versions and review deadlines. The package freshness assessment is persisted separately from the immutable package.

- POST /api/v1/research/memory/search (owner only)
- POST /api/v1/research/runs/:id/freshness (owner only)

## Phase 8 — Orchestration, quality gates and Layer 4 handoff

Personalized research cycles accept a durable idempotency ID, an explicit ranking/learning-time budget and optional already allocated run IDs. At most two runs advance in parallel through ranking, investigation, extraction/evidence, synthesis, gaps and curation. A renewable PostgreSQL lease prevents simultaneous cycles for the same learner; persisted stage checkpoints support resuming interrupted work without repeat paid model calls. Stage failures remain visible; a cycle can complete partially. Continuous maintenance rechecks memory and recent packages without calling providers. Scheduling is disabled by default; use BAYMAX_RESEARCH_INTERVAL_MINUTES or BAYMAX_RESEARCH_MAINTENANCE_INTERVAL_MINUTES to enable the corresponding loop.

The Layer 4 handoff contains the immutable KnowledgePackage only if its final critic validates atom identity, exact source passage references, conflict checks, source freshness, learner scope, and budget. The package is always evidence-qualified rather than an independent scientific verdict. Operational evaluation reports cycle completion, attribution coverage, reuse, selected atoms and conservative resource reservations, plus explicit feedback. It does not assert ranking precision or improved learning from real users without labeled measurements. The synthetic test fixtures verify ranking decisions, provenance, budget, scope and critic rejection. No final article generation or publication occurs here.

- POST /api/v1/research/cycles (owner only)
- GET /api/v1/research/cycles
- POST /api/v1/research/runs/:id/handoff (owner only; validates current package)
- POST /api/v1/research/feedback (owner only)
- GET /api/v1/research/evaluation

All eight implementation phases are covered by the repository's test/CI workflow. See the ADR index for decisions and constraints.
