# ADR 0020 — Independent, reproducible research evaluation baseline

- **Status:** Accepted
- **Date:** 2027-01-01

## Context

Layers 1–3 have contract, integration, and browser tests. Passing those tests proves software behavior under the tested conditions, not that research is relevant, factually supported, or useful to a learner. Adding providers or more agent calls before measuring the existing system prevents evidence-based comparisons.

## Decision

Phase 0 creates an offline research evaluation harness under `tests/support/research-evaluation`, invoked by `npm run eval:research`. It does not add another deployed engine, provider, route or persistence service. Each scenario declares a fixed objective, prior-knowledge rubric context, synthetic authorized source records, expected findings, source lineage labels, negative controls and a resource budget. The runner seeds one isolated PostgreSQL schema per case via the existing authenticated API, then executes actual Layer 2 discovery, Layer 3 cycle, and the handoff critic. Gold findings and relevance labels are used by the evaluator only, never by the pipeline. Every synthetic document belongs to the dedicated synthetic learner or a separate synthetic owner.

The independent scorer validates citation offsets against original fixture fields, document versions and source ownership instead of trusting the engine's own reported coverage. It reports essential-source recall, relevance precision, exact-source attribution, gold extraction and delivery, lexical precision, question retrieval, missing/disputed findings, lineage inflation, resource reservations and latency. Empty denominators are undefined (JSON null), never perfect scores. The baseline records known misses; quality issues are not hidden behind a passing functional check. Unauthorized acquisition, budget overruns, invalid references and promotion of quarantined/private content fail the test. Disagreement recognition and relevance are measured as quality issues until a separately approved research-quality gate is defined.

Phase 0 forbids real outbound calls, model use and paid expenditure. The runner supplies a rejecting public-network adapter and no AgentClient provider; fixed fixtures use reserved .invalid URLs. Source rights are limited to original synthetic summaries and explicit synthetic owners; external reference leads are not downloaded or treated as verified citations. Future real-provider tests require explicit opt-in, recorded model/version and token/price/authorization budget, scoped synthetic inputs, and a separate report. Credentials come from an approved secret configuration, never a committed file or report. No automatic fallback to paid services is permitted.

Reports contain the corpus digest, version, mode, counts, per-case observations and limitations. Comparisons require the same dataset and metric definitions. Keep historical baseline artifacts immutable, version evaluation changes rather than overwriting past results. Use independent human-reviewed or externally calibrated semantic evidence judgments for real factual accuracy; deterministic lexical matches alone never prove real-world truth or learning retention.

## Alternatives

- Reuse operational metrics alone: cannot distinguish plausible but irrelevant conclusions from correct learning outcomes.
- Add live providers first: introduces changing search results, dependencies, rights and costs before a controlled reference exists.
- Have the researcher grade its own output: risks rewarding verbosity and self-confirmation; gold labels and scoring remain separate.

## Consequences

No production behavior changes. The control is executable in CI against PostgreSQL + pgvector without API credentials. It deliberately exposes the baseline's current lexical verification and relevance limitations. Later phases may add model-evaluated and live-web benchmarks, semantic judgments, and real learning outcomes without replacing this deterministic regression suite. See [evaluation guide and baseline](../evaluations/README.md).
