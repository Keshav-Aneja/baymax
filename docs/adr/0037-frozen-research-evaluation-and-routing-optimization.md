# ADR 0037 — Frozen research evaluation, routing optimization and bounded validation

- **Status:** Accepted for candidate.
- **Date:** 2027-01-02

## Context

A handful of successful examples do not establish general research quality. The original fixed route and newer planner must be compared at the same maximum request budget, including failures, cross-domain tasks, missing providers, prompt-injection attempts, and verification/rights constraints.

## Decision

- Freeze 100 synthetic task labels across engineering (25), academic (20), emerging (15), verification (15), foundational (15) and cross-domain (10). Reserve a 22-case holdout split; tune broad intent cues from development failures only. Score unique desired capability matches, complete task plans, step precision, reserved calls and unsafe steps. Compare the original fixed GitHub + OpenAlex reference plan, the phase-6 policy and the tuned policy. Include one-provider-at-a-time ablations. These are route-label checks, not evaluations of provider content quality. Provider and full-text paired PostgreSQL fixtures, frozen learning modules, independently judged semantic content and actual learner retention are separate measurements.
- Classify intent before incidental domain words. Recognize mixed evidence-and-implementation objectives with a separate bounded cross-domain skill. Keep the same explicit public query, owner provider allowlist and immutable budgets. A provider that appears redundant in the capability-label ablation is not automatically removed: actual diversity of source content, quota resilience and prior paired evidence acquisition may justify alternatives. Keep optional integrations default disabled when free entitlement, rights or live benefit are unknown.
- Replace one discovery-origin lookup per ranked resource with a single bounded indexed lateral SQL query over at most 100 distinct URLs, at most ten origins per URL. Preserve owner filter, stable first-seen ordering and lineage semantics. Benchmark the old and new queries using identical PostgreSQL fixtures and count database round trips, not assumed production latency.
- Upgrade all Zod consumers to patched 4.6.7 for [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5). Explicit record keys, partial enum-key records, typed shared AgentClient schemas and separate refined assessment-base/public projection preserve existing contracts. Verify the direct/lockfile versions, bounded oversized invalid input, runtime dependency audit and all existing end-to-end regressions. Do not treat a clean dependency audit as a guarantee of total security.
- Keep independent LLM evaluation separate from deterministic tests and synthetic provider responses. The existing secret-bearing workflow runs only from main, so no candidate branch may weaken that guard. A new live judge result requires the approved, reviewed main revision and authorized Go configuration; do not report a fabricated score.

## Consequences

Routing improves measured plan capability coverage, security and database efficiency under controlled conditions. Unchanged default module quality, lack of a live provider comparison and lack of retention data remain visible. The candidate is not automatically merged, deployed or given new external authority.
