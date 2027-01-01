# Learning engine work order 08 — bounded semantic advisor

**Decision: keep disabled.** This is an offline fake-provider experiment, not an online semantic-advisor release. Evaluated code: [b8c6702](https://github.com/Keshav-Aneja/baymax/commit/b8c67029cf694b34183c15ebcb7ff5e4cc4f0cd1), exact tree `8e7920f797c32ac641203dbd67f8c1e880d05f44`. [Spec 08](../../Baymax-learning-engine-specs/08-semantic-advisor-experiments.md) · [ADR 0031](../adr/0031-bounded-offline-research-advisor.md) · [Phase 07](learning-work-order-07-handoff.md).

## Implementation and safety

A separate research-owned port provides an explicitly disabled default and opt-in offline-only structured advisory layer. Strict schemas and opaque request-local criterion/passage IDs protect the input/output boundary. The adapter uses the existing shared AgentClient, fixed untrusted-data prompts, finite synthetic authorization, a single atomic attempt, positive tariff and bounded token/monetary reservation, an independent deadline and post-response scope/version check. No live model is configured; bootstrap rejects an experiment composed with a live model. Actual requests in this evaluation invoke only a deterministic fake client. No online reservation migration or provider entitlement is assumed.

Grouping proposes a complete coherent partition of the existing frozen criteria, never new query strings. K rebuilds local queries, rejects missing/duplicate/incompatible criteria or dependency changes, and restores baseline on no improvement. Ranking is restricted to the first predeclared eligible group and eight already permitted candidates, blend (0.8\,deterministic + 0.2\,advisorFit); all other groups and candidates remain unchanged. Level judgments stay diagnostic, not factual support. Exact immutable source/version bindings are retained locally for replay validation, not sent to a provider. Declined, invalid, stale, timed-out and interrupted treatments fail closed. Placebo passes through the same adapter and explicitly preserves baseline order.

Vector fusion is separate; reciprocal rank fusion over matched model/dimension/current version and eligible lexical candidates is tested using pre-existing synthetic pgvector rows. No embeddings are generated. The frozen pilot corpus has no authorized compatible vector list, so its vector arm is exact lexical fallback.

## Paired synthetic measurements

Three cases, five isolated arms each (15 runs, 12 paired comparisons). [Machine-readable matched outcomes and final regression rows](learning-work-order-08-handoff-summary.json). Same sources, 60-minute research budget, initial questions, and selected document allowance. The deterministic baseline is the strongest current phase06-shadow technical path; no reviewed material is injected.

| Arm | Delivered / required | Supported criteria | Question records | Unique charged versions | Citation validity | Fake calls |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Deterministic baseline | 8/9 | 2 | 9 | 11 | 11/11 | 0 |
| Protocol placebo | 8/9 | 2 | 9 | 11 | 11/11 | 3 |
| Grouping only | 8/9 | 2 | 9 | 11 | 11/11 | 1 |
| Ranking only | 8/9 | 2 | 9 | 11 | 11/11 | 3 |
| Missing-vector fallback | 8/9 | 2 | 9 | 11 | 11/11 | 0 |

Grouping changed ordering/queries for the cache scenario; ranking changed the ordering for inference. **Neither adds a delivered essential.** Two ranking outputs had no useful order change and fell back. All placebo and missing-vector arms reproduce the normalized deterministic order, charges and outcomes exactly. No case loses a delivered essential. The 7 simulated calls had conservative input/output reservations under a fictional tariff, not actual token use or billed spend; cost per additional delivered essential is undefined, not zero, because gain is zero. One local timing sample per arm is exploratory, not a production SLA.

The grouping and ranking hypotheses do not clear the promotion bar. Keep disabled. The absent-source bottleneck remains larger than the retrieval/selection bottleneck and a model cannot resolve a missing authorized source.

## Verification and limitations

Tests exercise exact group partitions, prerequisite/condition preservation, worked fit blending, full strict response validation, denied consent, rights, unavailable cap, zero and invalid tariff/budgets, malformed output, stale bindings, deadline, cancellation and one atomic reservation. Actual isolated PostgreSQL research comparisons include placebo/missing vectors and malformed group/rank fallback; a separate PostgreSQL vector case verifies no mismatch or stale-version revival. No raw provider output or private input is stored in public reports.

Final matched 28-trial shadow recheck is unchanged at 69/119, macro 61.07%, 23 technically ready; actual unreviewed learner gate still withholds all 23 and reports five no-opportunity trials. Research exact citations 116/116, 113 charged versions. Phase0 recheck retains 56/56 essential extraction/delivery, 63/63 exact citations, 58/58 retrieval recall, 60/60 question records and zero quality/safety violations; all 26 acquisition experiment rechecks match phase07 and original nine archived response arms match the earlier shadow outcome. All 212 local tests passed (87 unit,95 integration,30 desktop/phone browser), lint, formatting, architecture boundaries, strict typechecks, builds and compiled startup/restart/shutdown smoke passed. The explicit advisor reservation and classification/matched-binding changes are in the exact evaluated code. [Hosted Foundation checks](https://github.com/Keshav-Aneja/baymax/actions/runs/53198954183) passed on the exact remote code. Actual online evaluation requires a separately authorized provider, data rights, tariff and account caps, durable transactional online attempt reservation and independent blinded human/locked-case review. No advisor or reviewer judges its own output for release. No claim of day 7/day 28 retention is made.
