# Baymax learning engine — eight-work-order implementation and final evaluation

## Executive conclusion

All eight work orders are implemented as sequential, cumulative candidate branches, with deterministic verification and explicit experimental boundaries. Phase 07 and 08 offline experiments are complete; live acquisition/model experiments require separate authorization and independent held-out evaluation, and are intentionally not enabled. Default application behavior remains legacy; the current cumulative candidate is not a production rollout.

The strongest verified research path delivers **69 of 119** required, source-backed outcomes versus **35 of 119** in the frozen legacy baseline. Macro coverage increases **28.45 percentage points**, from **32.62% to 61.07%**. No originally delivered outcome was lost on the frozen matrix. This is a technical evidence delivery benchmark, not a human learning effectiveness score.

## Matched technical results

| Work order | Delivered / 119 | Macro coverage | What changed |
| --- | ---: | ---: | --- |
| 01 — measurement | 35 | 32.62% | Frozen baseline, exact rubric and decision trace |
| 02 — evidence capacity | 63 | 57.50% | Reject metadata evidence slots, unique capacity/charges |
| 03 — objectives | 63 | 57.50% | Immutable criterion plans and earliest-loss diagnostics |
| 04 — targeted retrieval | 69 | 61.07% | Targeted groups, answerability/diversity and scoped repair |
| 05 — lesson gate (shadow) | 69 | 61.07% | Whole reviewed units, exact teaching fit, independent handoff |
| 06 — learner journey (shadow) | 69 | 61.07% | Owner material/assessment binding, next lesson, idempotent session |
| 07 — acquisition experiment | 69 | 61.07% | Equal-budget offline acquisition ablations; production unchanged |
| 08 — advisor experiment | 69 | 61.07% | Bounded fake grouping/ranking, vector-only separated; production unchanged |

| Frozen 28-trial metric | Legacy | Final phase06-shadow research path |
| --- | ---: | ---: |
| Required source-backed outcomes delivered | 35/119 | 69/119 |
| Initial slots (including repeats/context) | 306 | 201 |
| Metadata-only initial slots | 140 | 0 |
| Repeated initial slots | 190 | 90 |
| Exact valid research citations | 61/61 | 116/116 |
| Technical-ready trials | 18 | 23 |
| Incomplete but technically ready | 15 | 15 |
| Newly gained required outcomes | — | 34 |
| Original delivered outcomes lost | — | 0 |
| Document units used / reserved | 306 / 312 | 113 / 276 |
| Local elapsed median / p95 | 918 / 1198 ms | 1248 / 2528 ms |

The outcome ratio is pooled over all 119 required outcome instances. The macro rate averages individual trial coverage, so 69/119 (58.0%) differs from 61.07% macro. Slot reductions are not additional model cost savings because this matrix has no paid/model calls; they measure evidence-use capacity. Final unique document charges are 113 within 276 reserved version units. No new budget expansion is required for the original matched gains. The final actual empty-material gate has local median/p95 923.5/1654 ms. The historical and concurrently verified samples are not a production SLA. A final isolated, same-code, sequential paired measurement reproduced all 35 legacy and 69 candidate outcomes: legacy p50/p95 1110.5/1407 ms, candidate 1219.0/2297 ms (p95 +63.3%); one call-order sample only. Do not claim production latency promotion passed. Optimize and rerun independently repeated measurements before rollout.

## Learner-serving results (different denominator)

A nonempty, technically-ready package is not automatically a lesson. The final **actual phase06** empty-reviewed-material control blocks 23 trials rather than serving unreviewed content (5 no-opportunity); all three reasons remain explicit: 12 inadequate-support, 6 unparsed and 5 no-check. None is a claim that an approved learner unit is ready. The source-backed technical metrics above are unaffected by this truthful serving gate.

The worked synthetic queue learning journey succeeds through real database and API, reviewed exact evidence and worked example, validated lesson selection, Layer 1 answer grading, misconception handling, idempotent result association, stale profile replan and the same built desktop/mobile browser journey including deliberately lost result response and retry. Merely opening or completing a lesson does not increase mastery. Human retention, transfer accuracy, usefulness, and 12-dev/24-locked topic promotion are unmeasured.

## Original three-topic request: archived response replay

The same nine authorized archived arms (original captures, no new source or model calls) are evaluated under the final shadow research path. Cold legacy has no ready package for any of the three topics. Gateway cold yields technically ready inference and quark foundations, but not agent verification. Augmented research is technically ready on all three. Cold inference/quarks expose 15/17 attributed research claims; augmented verification/inference/quarks expose 11/15/16 respectively. More claims do not demonstrate more useful knowledge. Those are technical sufficiency verdicts, not proof that a learner received a complete assessed lesson; the approved content/check gate must still be satisfied.

## Separate ablations, not additive gains

- **Acquisition (07):** 26 arms, 13 pairs, 24 fake gateway requests. At equal per-pair budgets, domain-disambiguated wording, a foundation-plus-gap strategy and abstract-vs-metadata provider choice each yield 3/16 technical gold outcomes rather than 0/16 on intentionally constructed synthetic response mappings. These use the same possible source-backed findings; do not add the improvements together. The original note ceiling gives 3/17 rather than 0/17, but the specialist negative control remains 0/1. This signals a promising hypothesis, not real provider evidence.
- **Semantic advisor (08):** 15 arms, three cases, baseline/placebo/grouping/ranking/vector-fallback all yield 8/9 technical outcomes, two formal supported criteria, nine questions, 11 version charges and 11/11 citations. No fake treatment adds a delivered outcome; no original outcome lost. Group/rank changed order in some cases but not final coverage. Keep disabled. No actual paid/model calls or generated embeddings.

## Where to improve next

Of the 50 technical outcomes not delivered in the final frozen matrix, **39 (78%) have no permitted supporting text**, nine are lost at retrieval and two at selection. Prioritize high-quality introductory and specialist source acquisition, rights-aware retrieval, and independent verification of educational quality over adding more agent calls. The live verification cold failure is the strongest example. Before claiming learner effectiveness, introduce authoring/review of checked content, a blinded learner-usefulness protocol, and delayed retention/transfer measurement; don't manufacture assessments to turn technical research into learner delivery.

## Verification and branch status

The final frozen matrix, active serving control, Phase0 quality matrix, nine archived replay arms and 26 acquisition rechecks are linked in the [final machine-readable report](learning-work-order-08-handoff-summary.json). Phase0 remains 100% essential delivery (56/56), citations (63/63), retrieval recall (58/58) and question records (60/60), with zero reported quality/safety violations. All 212 final local tests passed (87 unit,95 integration,30 desktop/mobile browser), along with formatting, typed lint, architecture boundaries, strict typechecking/builds, and compiled startup/restart/shutdown smoke. Hosted CI for the exact phase06 and phase07 code is green ([06](https://github.com/Keshav-Aneja/baymax/actions/runs/53195786309), [07](https://github.com/Keshav-Aneja/baymax/actions/runs/53197119084)); [phase08 CI](https://github.com/Keshav-Aneja/baymax/actions/runs/53198954183) also passed on the exact final code. Each work-order report is linked below. The comprehensive implementation is on [learning-engine/phase-8](https://github.com/Keshav-Aneja/baymax/tree/learning-engine/phase-8), code commit [b8c6702](https://github.com/Keshav-Aneja/baymax/commit/b8c67029cf694b34183c15ebcb7ff5e4cc4f0cd1); main is not merged by this work order, and no default production behavior or account subscription has been enabled.

1. [Measurement and baseline](learning-work-order-01-handoff.md)
2. [Evidence capacity](learning-work-order-02-handoff.md)
3. [Objective snapshots](learning-work-order-03-handoff.md)
4. [Targeted retrieval and repair](learning-work-order-04-handoff.md)
5. [Reviewed lesson selection](learning-work-order-05-handoff.md)
6. [Learner journey](learning-work-order-06-handoff.md)
7. [Offline acquisition experiments](learning-work-order-07-handoff.md)
8. [Bounded semantic advisor](learning-work-order-08-handoff.md)
