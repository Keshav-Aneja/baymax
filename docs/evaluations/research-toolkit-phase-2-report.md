# Research Toolkit Phase 2 — bounded scholarly acquisition

## Scope and method

[ADR 0032](../adr/0032-scholarly-metadata-and-publication-warnings.md) · [Phase 2 design](../designs/research-toolkit-phase-2.md).

Four integrations are implemented: OpenAlex discovery and identity; Crossref DOI identity/version and publisher/Retraction Watch signals; OpenCitations citation/reference traversal; Unpaywall location discovery. Default is disabled, with explicit authorization, owner consent, shared PostgreSQL provider reservations, fixed HTTPS endpoints, no implicit retries, 1 MB response cap and conservative local caps. Metadata remains discovery-only; no full-text content is fetched. A known correction or retraction withholds previously ready reviewed packages without rewriting historical snapshots.

## Three-topic acquisition experiment

The reproducible integration test `tests/integration/knowledge-opportunities/scholarly-benchmark.test.ts` uses synthetic provider responses and real isolated PostgreSQL/Fastify. It intentionally makes a relevant citation neighbor invisible to keyword search. Both arms have the same three-request budget. Keyword arm queries three times; citation arm performs one keyword search, one reference lookup and one exact DOI resolution. We measure exact predeclared identities, not subjective relevance scores.

| Topic | Repeated keyword leads | Graph-enabled leads | Requests per arm | Authorized new evidence-text documents |
| --- | ---: | ---: | ---: | ---: |
| Closing the AI verification loop | 1 | 2 | 3 | 0 |
| Inference engineering | 1 | 2 | 3 | 0 |
| Quarks | 1 | 2 | 3 | 0 |
| Total | 3 | 6 | 9 | 0 |

All three tests passed. That is 3 additional fixture-relevant identities at equal request count, and the resulting citation relation is queryable via the discovery API. This is a controlled mechanism check, **not** a measured real-world OpenAlex/OpenCitations recall improvement: the transport was synthetic and the fixture deliberately establishes citation-only relatedness. The actual retrievability, relevance and source rights of the new provider responses are unverified. No pedagogical gain is attributed to metadata.

## Safety verification

Live local PostgreSQL and the actual API were used with deterministic simulated provider transports. Specific tests verify disabled providers do not make requests, unauthorized actor/consent requests are rejected, global quota is shared with the original search gateway, DOI/identifier mismatches fail closed, private metadata deduplicates without becoming evidence, traversal persists only bounded edges, OA links are not followed, owner history is isolated, alias identification is stable, and publication warnings persist after an empty later response. A separate end-to-end research fixture verifies a positive publisher correction invalidates a previously ready v1/v2 learner handoff while preserving the immutable knowledge package. No credentials, learner-specific text, or raw third-party response bodies are included in this report.

## Regression verification

- **218/218 local tests:** 87 unit, 101 integration, 30 desktop/mobile browser tests. Strict TypeScript tests and package checks; lint; 437 architecture-boundary modules; formatting; builds; compiled backend/scheduler startup, shutdown and restart all passed.
- Frozen Phase 0 deterministic research suite, 20 cases: 56/56 essential findings extracted and delivered, 63/63 exact citations, 58/58 retrieval recall, 60/60 question retrieval, 60/62 retrieval precision, zero quality or safety violations; unchanged versus the quality-fixes baseline. No outbound attempts, reserved tokens, model calls or cost.
- Frozen 28-case shadow learning regression, matched against prior work order 08: 69/119 technical outcome deliveries, 61.07% macro coverage, 23 technically ready / 5 no opportunity, 116/116 valid research citations and 113 charged document versions, all unchanged. All 28 per-case dispositions, outcome paths, coverage, answerable coverage, precision-at-5, citations and document charges match. These are shadow research outcomes, not proof of learner-ready delivery or retention.
- Nine archived response-replay arms over the three original topics: all nine reproduce the previous qualifying-opportunity count, technical package readiness, claim statements/provenance, minutes and question counts. Legacy cold: 0/3 technically ready; archived gateway cold: 2/3; gateway augmented: 3/3. The verification-loop cold case remains unresolved. These are the same original Crossref/arXiv captures, not new OpenAlex or OpenCitations live responses.

## Decision and next step

Promote the implementation only as a default-disabled candidate. There is a demonstrated capability increase in the synthetic graph test, no regression on the matched evidence/learning fixtures, and no measured real-world coverage gain from the new providers yet. Provider-specific live contract validation and the actual three-topic acquisition benchmark require an explicitly authorized configuration and permitted source rights. Phase 3 should implement rights-aware, bounded source retrieval and HTML/PDF extraction (with provenance and text adequacy checks) and then re-evaluate technical and actual reviewed-learning outcomes on matched sources. Better discovery does not itself fix the missing full-text bottleneck.

## Reproduction

Set `BAYMAX_TEST_DATABASE_URL` to a disposable PostgreSQL with pgvector, never production. Run `npm run format:check`, `npm run lint`, `npm run lint:boundaries`, `npm run typecheck:tests`, `npx turbo typecheck test build --concurrency=1`, `npm run smoke`, and `npm run test:e2e`. Deterministic research: `npm run eval:research -- --baseline docs/evaluations/phase-0-quality-fixes.json`. Shadow: `npm run eval:learning -- --treatment phase06-shadow --baseline docs/evaluations/learning-synthetic-v1.json`; compare the same 28 keys against the [work order 08 report](learning-work-order-08-handoff-summary.json). Original archived response captures and raw source sentences are intentionally excluded from this public report. The synthetic three-topic integration tests are part of the standard integration suite.
