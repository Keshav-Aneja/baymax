# Research Toolkit Phase 5 — Intelligent orchestration

## Matched fixture experiment

The actual backend APIs, real typed provider adapters and PostgreSQL persistence were exercised with synthetic responses. The fixed arm uses GitHub and OpenAlex regardless of the objective. The routed arm selects two calls from the same permitted provider set. Relevance labels were predefined by scenario; this is an engineered capability exercise, not a blinded/real-world relevance benchmark.

| Topic                            | Fixed relevant sources / 2 calls | Routed relevant sources / 2 calls | Difference | Routed source text |
| -------------------------------- | -------------------------------: | --------------------------------: | ---------: | -----------------: |
| Closing the AI verification loop |                                2 |                                 2 |          0 |                  0 |
| Inference engineering            |                                1 |                                 2 |         +1 |                  0 |
| Quarks                           |                                1 |                                 2 |         +1 |                  1 |
| Total                            |                                4 |                                 6 |  +2 (+50%) |                  1 |

Relevant source yield increased from 4/6 to 6/6 on these fixtures (66.7% to 100%, +33.3 percentage points), with no increase in the six HTTP calls. One arXiv source supplied candidate abstract text; the fixed arm had zero. This is not a 50% improvement in actual learning quality. The verification scenario deliberately shows no gain. Search metadata alone remains ineligible for factual support. Phase 6 is responsible for verifying claims against sources and tracking reuse/revalidation.

## Reliability and boundaries

Planning does not dispatch. Explicit owner approval of immutable plans, bounded independent branches, fixed alternative providers, charged reservations, owner scope, idempotent run identity, stale reservation recovery without replay, elapsed-budget enforcement, and provider-level limits are covered by tests. Optional local research uses the previously implemented discovery and research engines without external discovery or model calls. The candidate does not auto-enable new providers or change main.

## Verification gate

- 97/97 unit, 114/114 PostgreSQL integration and 30/30 desktop/mobile browser tests: 241 passed, zero failures or skips. Includes actual shared-provider fallback and concurrent execute idempotency.
- Strict TypeScript, architecture boundaries (486 modules), compiled backend and frontend, startup/shutdown/restart smoke, and changed-file formatting and lint passed. Whole-repository ESLint with default 2 GiB heap exhausted memory on the cloud computer; the changed-file check with a 4 GiB heap passed, and hosted CI runs the full repository gate with a 4 GiB heap.
- Independent live LLM scoring has not been performed; no live provider calls were made. The measured gain is capability choice and relevant fixture source retrieval per request, not an independently judged learning-module gain.

## Frozen regression comparison

- Phase 0: all 20 fixed cases unchanged; 56/56 essential findings delivered, 63/63 exact citations, 58/58 retrieval recall, 60/62 precision, 60/60 question retrieval, zero quality/safety issues.
- 28-case shadow: 69/119 technical outcomes, 61.07% macro coverage, 116/116 valid citations, 113 charged versions. All 28 dispositions, coverage, outcome paths, answerable coverage, precision-at-5, citations and charges match Phase 4.
- Full-text intervention remains 0/9 → 8/9 essential findings, with 2/3 for verification, 3/3 inference and 3/3 quarks. All nine archived provider replay arms preserve the same documents, provider request logs and package outcomes (not a new live crawl).
- [Machine-readable results](research-toolkit-phase-5-summary.json).

The unchanged shadow results are expected because the frozen regression does not opt into new routing. The paired routing experiment isolates the new capability.
