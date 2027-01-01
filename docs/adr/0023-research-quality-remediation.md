# ADR 0023 — Research quality remediation after Phase 0

- **Status:** Accepted
- **Date:** 2027-01-01

## Context

The 20-case deterministic benchmark and the independent Go decision judge identified a scoped contradiction that was delivered as two supported facts, a retrieved unrelated sentence that was promoted to a learning atom, and an explicit statement of missing migration instructions that was taught instead of preserved as an unanswered question. The semantic judge also questioned the relevance of several gold-labeled foundational facts: those disagreements require human review, not suppressing valid content to optimize a metric.

## Decision

- Normalize simple explicit opposites, including present-tense do-support and contractions, without generalizing across conditions, quantities, scope, hedging or multi-negation. Reuse the same conservative assessment at extraction, synthesis, curation and handoff. Do not infer arbitrary semantic contradictions.
- Retain learner-authored active objectives in research briefs; require a lexical anchor in the selected claim itself to an explicit topic/alias or two substantive objective terms, even if the containing document is relevant. Curation records why unattributed relevance is deferred. The handoff critic independently rechecks persisted packages against current topic and brief context. This is conservative screening, not semantic relevance or a reason to remove valid context merely because a judge is uncertain.
- Preserve explicit source-coverage omissions as inspectable observations, not teaching atoms. Surface a nonblocking evidence gap with the source's exact wording and claim ID. Do not mark it resolved merely because another fragment was retrieved. A retrieved question with no relevant, attributed factual evidence remains a gap. Future semantic research can evaluate whether new evidence answers it; metadata alone cannot establish completeness.
- The benchmark recognizes omissions when an unresolved gap explicitly quotes the appropriate fixture's source omission, links the source-backed claim, and appears in a ready package's open questions. Exact words of a missing gold answer are not required or supplied to the engine. Core retrieval/extraction/citation metric definitions and dataset remain unchanged; the gap-quality issue criterion is refined, so report its change separately.
- Keep the immutable first live Go report with the original deterministic baseline. Record delivered statements alongside judge IDs for auditable human review. Increase estimated allowance reservations to account for multiple decision questions; reconcile measured allowance against reservation and aggregate limit, stop rather than falling back.

## Consequences

No new network provider, model inference in the research pipeline, schema migration or paid execution is required. Real-world relevance and entailment remain uncertain, especially for paraphrases and domain synonyms; compare the same frozen evidence corpus before and after the tooling gateway and separately measure discovery with live providers.

Existing packages are not silently rewritten: handoff rejects packages that fail the new policy; re-run research for updated packages. See the historical [live Go report](../evaluations/phase-0-go-baseline.json).
