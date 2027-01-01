# ADR 0029 — Owner-reviewed material and versioned learning sessions

- **Status:** Accepted for the explicit phase06 candidate; legacy remains the default.
- **Date:** 2027-01-02

## Context
A qualified research package is not a teaching session. A lesson requires approved text, an assessed promise, current evidence and an actual registered question. An answered check must affect learner state through the existing assessment engine, not a second scoring system.

## Decision
- Add the isolated learning-session-engine core workspace, with independent Materials and Sessions services, contracts, ports, pure policies, scoped backend adapters and PostgreSQL repository. Bootstrap composes all inter-engine dependencies; no core-to-core implementation imports. The existing shared agent and external service boundaries remain unchanged.
- Approval is owner-only and immutable per material revision. A material pins the objective snapshot, canonical concept, exact current allowed source spans, criterion IDs, dependency scope, and actual assessment question revision. Reviewed paraphrased relation mappings require an explicit recorded justification and exact source context; unreviewed, stale, conflicting, unanchored or excluded content is withheld. Local lexical checks are conservative corroboration, not automatic proof or reviewer replacement.
- Migration 17 stores owner-scoped materials, immutable session snapshots and append-only events, with composite foreign keys and a partial unique index on owner/assessment event. Retry returns the same result or conflicts on a changed binding. Only existing authoritative assessment evidence can link a result; no client-supplied grade, extra profile updates, or mastery from reading/completion. The session never returns answer keys. A profile revision invalidates serving old material; committed result recovery remains possible.
- Recommendation consumes only revalidated whole units; budget, exclusions, due review, prerequisite and misconception state take precedence. Feedback is scoped to the same objective, not a global learned preference. Equivalent recent outcomes are suppressed unless reviewed changes, due review, recovery or explicit preference justify another pass.
- Operator opts in through BAYMAX_LEARNING_TREATMENT=phase06 for local candidate verification. Default legacy mode hides the session UI; no production rollout or automatic approvals. Session content and assessment result remain separately auditable.
- Expose an owner-scoped objective snapshot lookup to support reviewed authoring. The original research inspection surface remains available. The frontend uses only public question fields; retries preserve the original attempt request.

## Consequences
Local reviewed material is a prerequisite, not a corpus-wide automatic lesson generator. Evidence replay and deterministic test results measure readiness, correctness, and selection, not knowledge retention or human learning gains. Real providers and human evaluation remain separate gates.
