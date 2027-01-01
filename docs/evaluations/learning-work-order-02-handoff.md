# Learning engine work order 02 — evidence capacity and stable selection

**Status:** Offline candidate experiment; legacy default remains active. This is a measured implementation step, not approval for learner-facing rollout.

Evaluated code: [0bd75cf7](https://github.com/Keshav-Aneja/baymax/commit/0bd75cf7e9168c31f08612f645907aaf907e36a1) (tree `a77519840ef642a36230b624fa82a95d67533e9f`, local commit `32634e7754bd77a94972af3e2b81e0dae86cd5e0`). A [test-only correction](https://github.com/Keshav-Aneja/baymax/commit/31d5d0232c7cd7de8b61b0c5042ac58295f2abea) updated the migration invariant to assert the ordered versions 1–13, without changing the evaluated application code.

[Work order 02](../../Baymax-learning-engine-specs/02-evidence-slots-and-stable-selection.md) · [Work order 01 handoff](learning-work-order-01-handoff.md) · [ADR 0025](../adr/0025-learning-engine-evidence-capacity-experiment.md)

## What changed

- A shared pure evidence-text eligibility boundary rejects discovery-only records, missing provenance, restricted or unauthorized material, empty/too-short or quarantined descriptions. Existing passage extraction independently applies the same sentence/quarantine rules. Raw discovery/gateway output is unchanged.
- The candidate evidence search filters before final selection, including a cheap bounded PostgreSQL prefilter for metadata-only records on lexical, vector and fallback queries. Current version, scope, source permissions and provenance are rechecked. K candidate qualification and direct/old-reference eligibility use the classifier; a no-candidate outcome does not silently trigger an unauthorized call.
- Research retrieval unions currently valid exact candidate versions, ranked evidence hits and at most one eligible remembered version. No automatic first memory/seed slot; score and candidate provenance determine rank. Distinct pool scanning is bounded and traceable.
- Unique-slot treatment pins the initial allocation to the run envelope (deep 3+3+3 vs previous 4+4+4, protects repair; standard 2+2; light up to 3). Concurrent local pools merge round robin. One newly admitted version charges once; matching repeated links may remain without another charge. Migration 13 holds the scoped durable charge ledger, including versions with no valid passages, guarded by run lease and settlement transaction. Follow-ups exclude previously investigated versions; unused local reservations are returned without touching uncertain external/model reservations.
- Stable-treatment ties use canonical source/version and normalized assertion/goal content, not run/atom IDs. Other ranking weights and educational gates are deliberately unchanged.
- Seven internal treatment modes support separate ablations. The selected treatment is persisted in ranking policy version; session retries, execution and handoff reject a mismatched configuration. Legacy default remains unchanged. No public request can select an experimental treatment. No new external/provider/model calls.

## Experimental results: frozen 28-trial learning matrix

The dataset, rubric, response fixtures, request keys, historical report and full coverage denominator (119 required-outcome instances) remain unchanged. Each treatment ran against fresh isolated PostgreSQL schemas. The model and real network are disabled. Each treatment report uses the same comparison control. The [compact machine-readable ablation summary](learning-work-order-02-ablation-summary.json) preserves all 196 trial outcome stages, per-treatment resource/citation counts, paired changes and raw report SHA-256 values.

| Treatment               | Delivered /119 | Macro essential coverage | Initial slots | Metadata slots | Repeat links | Citations valid | Ready trials | Incomplete ready |
| ----------------------- | -------------: | -----------------------: | ------------: | -------------: | -----------: | --------------: | -----------: | ---------------: |
| Legacy                  |             35 |                   32.62% |           306 |            140 |          190 |           61/61 |           18 |               15 |
| K admission only        |             35 |                   32.62% |           270 |            104 |          167 |           61/61 |           18 |               15 |
| R admission only        |             46 |                   46.07% |           249 |              0 |          163 |           89/89 |           23 |               18 |
| Both admission filters  |             49 |                   47.86% |           258 |              0 |          169 |           92/92 |           23 |               18 |
| Both + unique slots     |             63 |                   57.50% |           201 |              0 |           96 |         108/108 |           23 |               15 |
| Both + stable selection |             49 |                   47.86% |           258 |              0 |          169 |           92/92 |           23 |               18 |
| Combined phase02        |             63 |                   57.50% |           201 |              0 |           96 |         108/108 |           23 |               15 |

**Measured gains:** 28 additional delivered outcomes and no historical delivered outcome losses; +24.88 percentage points macro coverage, +80% pooled delivered outcome count. Metadata-only occupied slots went from 140 to 0. Initial repeat links fell from 190 to 96 (-49.47%); total initial slots fell from 306 to 201 (-34.31%). The actual combined run charged 105 durable unique versions; each completed run's usage reconciles to its ledger. Stable tie policy does not alter the aggregate 60-minute coverage; the controlled 100 run IDs in both sentence orders produce one invariant selection.

| 60-minute arm               | Legacy macro coverage | Combined macro coverage | Legacy ready /4 | Combined ready /4 |
| --------------------------- | --------------------: | ----------------------: | --------------: | ----------------: |
| Seed                        |                81.67% |                  90.83% |               4 |                 4 |
| Seed + leads                |                   10% |                  90.83% |               1 |                 4 |
| Seed + specialist abstracts |                   45% |                     65% |               4 |                 4 |
| Seed + both                 |                   10% |                     65% |               3 |                 4 |
| Warm default                |                81.67% |                  90.83% |               4 |                 4 |
| Cold legacy                 |                    0% |                      0% |               0 |                 0 |
| Cold gateway                |                    0% |                      0% |               2 |                 3 |

K filtering avoids some wasted runs, but does not prevent a later R re-search from admitting leads; R filtering is necessary. Unique-version allocation gains beyond evidence admission. The remaining false-ready problem is **not solved**: 15 of 23 combined ready handoffs still lack one or more full-goal rubric outcomes; the cold cases intentionally lack essential source text. No real learner assessment has been performed.

Same-revision seeded+both still loses six previously delivered seeded outcomes: the quark scattering experiment and five inference mechanics/cost outcomes. This is a **promotion-blocking known deficiency**, not swept under aggregate gains. Further targeted retrieval and objective coverage (03–05) are necessary; the stronger aggregate numbers do not justify switching the legacy default.

## Private real response replay (same historical nine arms)

The archived six source responses and 17 seed notes were replayed on the candidate without network/model calls. Counts are descriptive; no claim that the extra source-reported statements are independently true or educationally superior.

| Topic                 | Prior cold / augmented selected claims | Phase02 cold / augmented selected claims | Qualitative change                                                                                                                                                |
| --------------------- | -------------------------------------: | ---------------------------------------: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AI verification       |                                  0 / 2 |                                   0 / 10 | Recovered explicit corrective execution feedback, verifier/test validity, held-out checks and auditing from the original notes. Cold still lacks usable evidence. |
| Inference engineering |                                10 / 10 |                                  10 / 10 | More source diversity; core mechanisms still displaced by engineering/deployment discussion.                                                                      |
| Understanding quarks  |                                  2 / 2 |                                  10 / 10 | Recovered confinement, strong interaction and nucleon mass in augmentation; advanced mixing still competes and beginner definition/evidence are missing.          |

The no-corpus cold start still gives 2/3 technically ready handoffs. The seeded augmentation gives 3/3. The real replay demonstrates useful recovery of existing evidence without new acquisition, and remaining pedagogical failures. Raw private snapshots and claims are not copied into the repository.

## Verification

Focused candidate tests passed: evidence admission/rights/quarantine, >25-metadata SQL refill, unique allocation and sharing, deep/standard/light ceilings, actual ledger settlement equals charged usage, rollback on other-owner version, duplicate ledger charge prevention and restart persistence, stable semantic selection in both orders over 100 run IDs, unchanged legacy controls. The candidate Phase 0 20-case run has 56/56 extracted and delivered findings, 60/62 retrieval precision, 58/58 recall, 60/60 questions with records, 64/64 exact citations (one additional valid reference), zero quality/safety violations. The original legacy Phase 0 run also has zero metric delta. [Foundation checks](https://github.com/Keshav-Aneja/baymax/actions/runs/53182159231) passed on the corrected revision (54 unit + 78 integration + 28 desktop/mobile browser tests, 160 total), including build/typecheck/lint/smoke. The local full check and startup/restart smoke also passed.

Short-budget stability: the 16 paired six-/fifteen-minute trials reproduced every outcome stage after simultaneously reversing source order and changing the request key; zero changed outcome stages, compared with seven changed delivered sets in the historical control. Stable selection is not equivalent to educational usefulness. The short budget still strands some required whole outcomes for Work Order 05.

Resource diagnostic: the legacy 28 trials allocated 312 and used 306 document units; combined phase02 allocated 276 and charged 105 durable unique versions. Both used 28 replay requests and zero model tokens/paid cost. Single-sample local median/p95 elapsed times were 1,124/1,679 ms legacy and 1,532/2,813 ms combined. The auxiliary candidate evaluation and short controls overlapped part of this run. These are not an isolated matched latency experiment, and the provisional +20% p95 promotion gate is unverified (observed +67.5%); measure and optimize separately before rollout.

## Reproduce

```sh
# Use an authorized disposable PostgreSQL 17 and pgvector database.
node --import tsx scripts/evaluate-learning.mts --treatment phase02 --baseline docs/evaluations/learning-synthetic-v1.json --output data/research-evaluation/phase02-recheck.json
node --import tsx scripts/evaluate-research.mts --treatment phase02 --baseline docs/evaluations/phase-0-quality-fixes.json --output data/research-evaluation/phase02-phase0-recheck.json
node --import tsx --test tests/unit/knowledge-opportunities/evidence-eligibility.test.ts tests/unit/research-curation/document-allocation.test.ts tests/integration/research-curation/evidence-slots.test.ts
```

Use the same command with `legacy`, `k-evidence`, `r-evidence`, `both-evidence`, `unique-slots` or `stable-selection` for paired ablations. These are internal evaluation treatments, not application input.

Timing sampled during local overlapping auxiliary verification is diagnostic, not a controlled SLA/p95, and no provider or LLM cost was incurred. A final isolated performance comparison and independent held-out learner-usefulness judgments remain part of subsequent work orders. Rollback chooses legacy for new runs and preserves existing candidate bindings and ledger; do not backfill or reinterpret legacy usage. The next step is objective preservation and independently graded shadow coverage in [Work Order 03](../../Baymax-learning-engine-specs/03-objectives-and-shadow-coverage.md).
