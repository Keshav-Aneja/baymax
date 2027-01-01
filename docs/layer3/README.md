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
