# ADR 0012: Research ranking and bounded run allocation

**Status:** Accepted

**Date:** 2027-01-01

## Context

Layer 3 researches knowledge opportunities rather than independently summarizing source URLs. Only current eligible Layer 2 opportunities may allocate research work.

## Decision

Introduce the Research & Curation Engine as a separate feature-owned workspace. Read Layer 1 context and the Layer 2 opportunity bank through a consumer-owned read-only port, wired in the backend composition root. Ranking is deterministic, explainable and policy-versioned: configurable normalized component weights and learning-mode defaults, hard scope/exclusion checks, metadata-based preliminary evidence scores, and explicit budget allocation. Scores are heuristics, not claims of verified educational value. Persist full decision records and immutable opportunity snapshots in PostgreSQL. Allocate only one active research run per opportunity; repeated identical snapshots and policies return the same ranking batch. Use transaction-bound repository operations and constrained, versioned lifecycle states. Budget is reserved across runs, not measured provider spend. Zero token/cost budget is local-only; Phase 1 performs no model calls.

## Consequences

Downstream research receives bounded run budgets, original learner/profile context version and opportunity evidence references. Pending runs can be cancelled without losing ranking history. Later phases implement investigation, evidence and verified knowledge; no Phase 1 result is presented as claim-level verification.
