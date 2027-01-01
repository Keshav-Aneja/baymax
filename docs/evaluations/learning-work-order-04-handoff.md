# Learning engine work order 04 — targeted retrieval and criterion-specific repair

**Status:** Implemented as versioned offline candidate; not promoted to default. A source-backed outcome is not a human learning result.

Evaluated code: [db5caa7c](https://github.com/Keshav-Aneja/baymax/commit/db5caa7c521d037bde4bb7b73439271ab9349d8d), local commit `a0fab485ae080e7544edbec3b27696db33889b29`, exact tree `99a15d196b17ad0ce816268e705e20bc10ea0023`. [Work order 04](../../Baymax-learning-engine-specs/04-targeted-retrieval-and-gap-repair.md) · [ADR 0027](../adr/0027-targeted-retrieval-and-durable-criterion-repair.md) · [Work order 03](learning-work-order-03-handoff.md).

## Implementation

- The prior frozen objective is carried into private validated search groups, keyed by plan revision and requested criterion. Primaries take precedence over equivalent alternates. Exact scoped aliases, relation cues, intact conditions and bounded queries drive local lookup; an unassessable introductory request can use at most two explicitly provisional hints but remains unassessed. Time-deferred required facets are not new retrieval work. The candidate protects one baseline context lookup within existing research allowance and one eligible explicit goal slot for mastery/practical mode, so exploratory results cannot consume the only requested goal slot.
- The candidate's existing overall learning budget remains unchanged. A multi-part explicit objective can use enough of that budget for whole parseable groups rather than inheriting the arbitrary legacy six-minute cap. Provisional facets do not inflate the commitment. Combined local searches, authorized external attempts and refreshes obey the same caller query ceiling; zero budget produces an explicit deferral. Only the existing approved canonical topic label goes to an external provider.
- A bounded heuristic ranks authorized documents by subject, relation, requested role, level/source fit and base score, with stable content ties and marginal criterion/source diversity. The numeric optional trace records the original rank, predicted scores, cutoff and origin; no private text is emitted. Prediction never establishes support.
- Migration 15 binds exact search groups and each repair action to an owner/run/plan/criterion scope. Groups are persisted in ranking before the deterministic brief. Dedicated reservation and settlement handlers preserve leases, exact claim evidence, unique-version charging, atomic usage updates, and idempotent retries. The alternate has its own gap/action ID and the zero-gain streak is reconstructed in durable attempt order. Prior adverse evidence and preparation requirements are retained; an unrelated paper cannot close a promised criterion.
- The final research coverage is recomputed before completing the gap stage. The independent shadow report still distinguishes the research and selected-delivery coverage; technical v1 readiness is not presented as completed learning.

## Matched benchmark

All five treatments used the same clean committed tree, 28 trials with the frozen dataset digest, 119 required outcomes, disposable isolated PostgreSQL schemas and the original document/iteration caps. [Machine-readable ablations](learning-work-order-04-ablation-summary.json) retain per-trial outcome stages, normalized shadow/repair data, resource counters and source-report hashes. No live provider or model calls.

| Treatment | Delivered /119 | Macro coverage | Initial slots | Repeated links | Unique version charges |
| --- | ---: | ---: | ---: | ---: | ---: |
| 03 shadow control | 63 | 57.50% | 201 | 96 | 105 |
| 04 grouped retrieval | 71 | 62.50% | 201 | 90 | 113 |
| 04 + answerability | 71 | 62.50% | 201 | 90 | 113 |
| 04 + diversity | 71 | 62.50% | 201 | 90 | 113 |
| 04 + exact criterion repair | 69 | 61.07% | 201 | 90 | 113 |

The complete candidate improves from original legacy 35/119 (32.62%) to **69/119 (61.07%)**, +34 outcomes and +28.45 percentage points macro coverage. Against its immediate matched control, +6 outcomes and +3.57 percentage points. Both specialist-augmentation inference arms now return latency, capacity and cost instead of an unrelated exploratory result that previously consumed the sole research slot. No historical delivered outcome was lost against the original baseline. All treatments still had zero metadata-only initial slots. The 04 cohort uses 276 reserved document units and 113 unique charges versus 105 in 03, not increased capacity; local discovery query counts rose from 36 to 117 across 28 trials within the caller caps. Replay requests remain 28, paid cost and tokens zero.

The ablation exposes a tradeoff, not a hidden win: grouped retrieval alone has 71 delivered outcomes. The full criterion-repair variant loses two experimental-evidence outcomes relative to that arm (one per quark specialist-augmentation condition) because an attributed related passage does not prove the exact promised observation and scoped inference. There were 28 criterion repair attempts in the original matrix, **zero newly passing deterministic criteria**. A failed new query cannot be relabelled a successful answer. The held-out synthetic mechanism fixture exercises a real positive resumed repair with one newly charged version, exact support, a settled gain of one, no duplicate ledger charge and idempotent final report. Additional targeted tests cover a mere cache mention, unrelated evidence, distinct primary/alternate, two-zero-gain restart, unmastered preparation, adverse evidence, scope, duplicate query rejection and transaction rollback. This is a positive technical control, not independent human assessment.

The original first attempt at 04 went from 63 to 35/119 because an overly narrow single-group search discarded useful context. Restoring bounded context recovered 63; prioritizing the actual requested goal and preserving provisional discovery scope recovered the inference outcomes. Another iteration caught and corrected the combined local/external query-budget failure. These corrections are part of the evaluated code; discarded experimental reports remain private and unchanged.

There are 23 technically ready trial results, 15 missing at least one full-goal rubric outcome. The scope-aware diagnostic now tracks 49 promised facets and five supported research/delivered facets, versus 21 and three in 03. Twenty-one scoped plans are incomplete and seven inference plans are unassessed. A larger frozen promise cannot be made artificially complete by reducing the denominator after retrieval. Same-revision seeded+both still loses the quark experiment and two inference mechanisms (batching and draft/speculative decoding) versus seed. Promotion remains blocked.

### Resource and latency diagnostics

| Treatment | Local median ms | Local p95 ms | Exact citations |
| --- | ---: | ---: | ---: |
| 03 shadow control | 1,104 | 1,849 | 108/108 |
| 04 grouped retrieval | 1,030 | 2,092 | 116/116 |
| 04 + answerability | 974 | 1,801 | 116/116 |
| 04 + diversity | 1,089 | 1,649 | 116/116 |
| 04 + exact repair | 1,058 | 1,662 | 116/116 |

One local replay sample, not a production latency guarantee or controlled human trial. The p95 sample falls about 10% against the same-revision 03 sample, but system scheduling/caches and the absence of network/LLM latency limit this comparison.

## Original real-response replay

The original captured six API responses and private source notes were replayed over nine historical arms with no network/model calls. Relative to 02, all three legacy cold arms remain empty; gateway cold remains technically ready for 2/3, augmented for 3/3. Claim counts remain 0/10 for verification, 10/10 for inference and 10/10 for quarks (cold/augmented). The technically ready verification and inference packages retain the same selected attributed statements; quarks retains nine of ten in each ready arm. No additional live evidence was acquired. There is no independent learner usefulness or human retention result, and cold verification still has insufficient usable source text. Do not confuse offline synthetic gains with new knowledge from live research.

## Verification

The eight focused tests passed on final code and the independent [Foundation checks](https://github.com/Keshav-Aneja/baymax/actions/runs/53187873561) succeeded. Both original Phase0 candidate and legacy runs passed 56/56 extracted and delivered essentials, 63/63 exact citations, 58/58 retrieval recall, 60/60 question records and zero quality/safety warnings. Candidate retrieval precision is 60/61 (legacy 60/62). Local formatting, typed lint, architecture boundaries, typechecks and builds passed. All 67 unit tests, 83 integration tests and 28 desktop/mobile browser E2E tests passed (178 total). Compiled startup, scheduler, shutdown and restart smoke passed. The final clean-tree replay and all four ablations passed their execution gates.

Reproduce the offline experiments:

```sh
node --import tsx --test tests/unit/knowledge-opportunities/query-plan.test.ts tests/unit/research-curation/criterion-repair.test.ts tests/integration/research-curation/targeted-retrieval.test.ts
node --import tsx scripts/evaluate-learning.mts --treatment phase04 --baseline docs/evaluations/learning-synthetic-v1.json --output data/research-evaluation/phase04-recheck.json
node --import tsx scripts/evaluate-research.mts --treatment phase04 --baseline docs/evaluations/phase-0-quality-fixes.json --output data/research-evaluation/phase04-phase0-recheck.json
npm run check && npm run smoke && npm run test:e2e
```

Run the same learning command with `phase03`, `phase04-groups`, `phase04-score` and `phase04-diversity` for ablations. The exact source-group heuristic does not prove source independence. Independent locked-topic/human usefulness and retention gates are not measured. The next task is [whole lesson selection and independent handoff validation](../../Baymax-learning-engine-specs/05-lesson-selection-and-handoff.md); preserve both query/repair snapshots and all historical evidence. Rollback selects legacy for new work without reinterpreting historical candidate bindings.
