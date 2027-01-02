# Research Toolkit Phase 6 — Advanced verification and research memory

## Matched verification fixture

A six-case labeled fixture exercises exact/opposite polarity, paraphrase, qualification, unrelated subject, numerical mismatch and invented source quotation. The baseline uses literal comparison. The treatment passes purpose-written semantic judgments through the production grounding and safety policy.

| Metric                                                                                   | Literal baseline | Grounding policy with synthetic semantic judgments |            Difference |
| ---------------------------------------------------------------------------------------- | ---------------: | -------------------------------------------------: | --------------------: |
| Correct relationship / abstention                                                        |        3/6 (50%) |                                         6/6 (100%) | +50 percentage points |
| Cases protected against numerical mismatch, explicit contradiction or invented quotation |              3/3 |                                                3/3 |             unchanged |

This measures processing of known synthetic judgments, not the quality or accuracy of a real semantic model. In a separate actual backend/PG/model-client integration fixture, literal comparison assesses 2/4 source relationships; the synthetic structured model response assesses 4/4, including grounded paraphrases and an independently identified candidate passage (50% → 100%). No actual hosted LLM was called. One mocked model dispatch reserved 1,748 tokens and zero cost; concurrent approvals cannot trigger a second dispatch, and re-verification makes zero additional model calls.

## Research reuse and source freshness

- Cold literal verification compares two source pairs; warm verification compares zero new pairs, reusing both cached decisions (100% fewer repeated comparisons). The repeated semantic audit reuses all four decisions with no additional model request.
- Current source access and exact versions are still revalidated; this is not a claim of zero storage reads or fewer external source retrievals. Revised content invalidates the affected pairs, removes stale semantic memory candidates and marks the package for review.
- A caller-provided same-model embedding retrieves a current remembered source where literal query words do not match. Other owners cannot see that private source; changed source versions disappear from semantic results. Embedding synthesis/provider accuracy is not evaluated.
- Equivalent-capability provider ordering adapts only from at least five observed calls for both providers with known outcomes; the separate tool-memory test checks insufficient history, unrelated objective and uncertain-call cases. No new real provider performance estimate is claimed.
- DOI/project/body/wording lineage and reported methodological constraints are visible. A source abstract remains insufficient to assess methods. Explicitly private or mixed-scope claims cannot be sent to the hosted model, even when the general semantic consent flag is set. No model-generated relationship alone promotes a proposed claim into a verified teaching atom.

Phase 6 adds owner-opt-in audit and permission-safe memory. It is not evidence that learners retain more knowledge yet. Phase 7 will broaden comparisons and tune routing; live independent judge remains an explicitly separate step.

## Verification gate

- 102/102 unit, 117/117 PostgreSQL integration and 30/30 desktop/mobile end-to-end browser tests: 249 passed, zero failures or skips. Strict TypeScript, changed-file formatting/lint, all 499 architecture boundaries, builds and compiled startup/restart smoke passed.
- Frozen Phase 0 twenty cases exactly unchanged: 56/56 essential findings delivered, 63/63 valid citations, 58/58 retrieval recall, 60/62 precision and zero quality or safety violations.
- Frozen 28-case shadow: 69/119 technical outcomes, 61.07% macro coverage, 116/116 valid citations, 113 charged versions, exact matches across all 28 outcome paths and metrics. This regression does not opt into advanced verification, so unchanged coverage is expected.
- Earlier full-text intervention remains 0/9 → 8/9 exact essential findings; nine archived provider replay arms preserve the same request logs, documents and package outcomes.
- [Machine-readable summary](research-toolkit-phase-6-summary.json).
