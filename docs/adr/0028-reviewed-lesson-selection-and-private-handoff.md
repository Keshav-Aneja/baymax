# ADR 0028 — Reviewed whole lesson units and independently checked handoff

- **Status:** Accepted for explicitly selected offline candidate treatments only. The default runtime and historical v1 behavior remain legacy.
- **Date:** 2027-01-02

## Context

An attributed research atom and a nonempty technical v1 package do not establish that the learner's promised criterion is answered, taught at their level, or assessed. Work orders 03–04 preserve the exact objective and evidence, but cannot establish readiness for a learner without review and a backed check.

## Decision

- Candidate new atom difficulty is determined from content (not research depth); unknown estimates use the compatibility intermediate enum while private fit carries unknown. Store atom identity and source-attributed facts unchanged. Derive teaching fit independently of requested mode or interest; scoped preparation, demonstrated confidence, review deadlines and exclusions apply. A reviewed accessible explanation can teach technical source material without changing the underlying atom.
- Research owns a read-only TeachingMaterials port. Its safe default returns no approved material. An approved record pins owner, exact run, plan revision, source versions, atoms, criterion links, actual check ID/review version, answer claims and reviewed visible text. Each visible explanatory sentence has a claim binding; the content-revision digest also pins the check, links, text and dependency graph. Missing, changed, unreviewed or unsupported material cannot qualify a lesson. No fake question or automatic approval is created.
- The whole-unit selector reuses existing provenance, factuality, conflict, relevance, preparation, mastery and exclusion gates, including adverse passages from failed follow-ups and other runs. It selects only complete reviewed groups with exact linked criteria and backed checks. Score uses gain per whole minute, stable content ties, dependency closure, fair per-run rounds and at most one strictly improving swap. Each atom is charged once; reviewed word/check/interaction estimates are split deterministically so the v1 exact item-sum invariant remains intact. Full parent backlog and narrower partial outcomes stay explicit. No unsupported statement is rewritten to fit retrieval.
- Migration 16 stores a private immutable decision for every contributing or declined run, bound by the exact run→package composite key. Package, run transitions, decisions, permitted memory and freshness are atomic. A package with any incomplete promised run has no learner-visible binary v1 package through any outward package path; an internal useful partial is retained for v2. Partial/blocked candidates cannot create public or private research memory entries. Candidate identity remains detectable on rollback.
- Owner-only v2 lesson handoff independently reloads the pinned plan, all authoritative artifacts, current learner, source versions and approved material/check revisions. It reconstructs exact selected units and sequence, validates dependency order, time, links, claim support, completion and freshness; it never trusts the stored ready verdict. Re-read current context before returning. Public v2 contains only unit references, safe gaps, parent remainder and session run statuses; no raw answers, private fit, or learner history. V1 raw package access also revalidates the active candidate and suppresses it on failure.
- Keep a separate phase05-shadow research treatment for the immutable Phase0 controls. The phase05 learner candidate with the empty default material port is intentionally blocked, not a regression disguised as successful learning. Phase06 will supply owner-approved materials and reviewed assessment storage.

## Alternatives

- Treat any source-linked atom as a lesson: rejected; relevance and provenance do not demonstrate the requested relationship or preparation.
- Automatically fabricate a question/answer or let a model approve its own explanation: rejected; the check and answer claims must be backed by actual approved material.
- Return useful partials as qualified to existing binary callers: rejected; this hides missing promised outcomes and can leak content from a failed handoff.

## Consequences

No live providers or new model use, no production cohort activation, no change to old package contracts. Existing research history stays intact and unassessed on the new surface. Rollback stops learner serving while retaining suppression of stored candidate partials; do not transform historic research into reviewed lessons. Human teaching usefulness and retention remain separate empirical gates.
