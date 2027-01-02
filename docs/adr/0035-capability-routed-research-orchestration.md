# ADR 0035 — Capability-routed research orchestration

- **Status:** Accepted for candidate, opt-in execution.
- **Date:** 2027-01-02

## Context

A fixed list of search providers is wasteful across implementation, scientific and verification objectives. A routing layer must improve evidence access without circumventing provider quotas, private learner scope, acquisition rights or the existing research pipeline.

## Decision

- Maintain versioned immutable owner-scoped routing plans and durable run checkpoints. A deterministic objective classifier chooses implementation-first, evidence-first, foundations-first, signals-to-primary or verification-loop skills. Depth adapts to the approved budget. Query strings leaving the system are explicitly approved public queries, never automatically generated from the private objective.
- Registry descriptors expose supported capabilities, enabled state, caps, minimum intervals and evidence class. Every planned operation is drawn from the intersection of capability, configured provider and owner allowlist. Explicit DOI, project, feed and document/version/rights inputs are the only authority for those targets. Fallback is a distinct predeclared provider, only after no incremental source version or candidate evidence. A pending branch cannot add operations or alter inputs in response to untrusted content.
- Separate private planning from owner-only versioned consent to execution. Use PostgreSQL migration 21, unique owner/plan run key and transaction-scoped claim/settle with worst-case call reservations. At most two distinct-provider steps may be in flight per run. The existing shared ledger remains authoritative about provider-wide quotas/rate; a deferred operation does not trigger implicit retries. Nested citation or feed calls reserve their maximum before execution. Unknown interrupted calls remain pessimistically charged; stale reservations are never replayed, and other permitted steps can resume. The elapsed run budget prevents new dispatch, while previously claimed bounded operations complete.
- Reuse the existing research gateway, scholarly, emerging and lawful acquisition Effect services; no parallel transport abstraction or additional provider credentials. Optional local discovery and research cycles use zero new external queries and no model calls. Record actual calls, distinct document IDs, current eligible source candidates, unknown reservations and per-class capability yield. Potential evidence is not entailment, sufficient coverage or independent corroboration. Phase 6 adds verification and source revalidation.
- Fixed versus routed experiments use identical approved request budgets with explicitly synthetic provider payloads and predefined positive/negative source labels. Report each topic, including unchanged performance, separately from frozen prior pipeline regressions and independently judged semantic quality.

## Consequences

Routing can select engineering docs rather than scholarly metadata or academic abstracts rather than repository listings without exposing private objectives. It is not an autonomous web agent and does not acquire new documents without permission. No main merge, new live provider activation or model spend is implied. Quality and learning gains require a live evaluation with independently reviewed sources.
