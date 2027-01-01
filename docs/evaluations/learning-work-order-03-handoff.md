# Learning engine work order 03 — immutable objectives and shadow coverage

**Status:** Candidate-only, no change to public handoff readiness or default application behavior. The benchmark measures source-backed outcome delivery and conservative criterion matching, not knowledge retention.

Evaluated code: [09ed05a7](https://github.com/Keshav-Aneja/baymax/commit/09ed05a7df931faa4a85f10b794ce78160e4e641), local commit `144d14cfa2e2d0f61a8e4fa2c492a491da87f29e`, exact tree `7ddd0cffe1fc7154c1b0939432cf9a0b28745e3d`. [Work order 03](../../Baymax-learning-engine-specs/03-objectives-and-shadow-coverage.md) · [ADR 0026](../adr/0026-learning-objective-snapshots-and-shadow-coverage.md) · [Work order 02](learning-work-order-02-handoff.md).

## Implementation

- `ObjectivePlan`, `ObjectiveFacet`, `Criterion`, `CriterionLink`, `CriterionResult`, `Coverage` and `ShadowVerdict` are strictly validated private contracts. The candidate planner preserves explicit goals and review tasks, with focus urgency rather than substitution. Inferred teaching dependencies order facets without creating new owner-confirmed prerequisites.
- Controlled enumerations inherit an explicit governing action and unambiguous scope. Exact normalized canonical names/aliases resolve in the scoped registry, while ambiguous or excluded terms remain pending. Broad introductory requests can propose definition/example facets, but remain provisional rather than promise an easier definition in place of a requested mechanism. Time excludes whole facet groups, never individual criteria. Unknown levels remain unknown.
- Semantic IDs use SHA-256 over normalized content, owner/topic/mode and canonical clause order; revision incorporates profile, policy, prerequisites and time. Candidate intent identity derives from the frozen content before planVersion, not from evidence obtained later. Migration 14 persists immutable owner/intent snapshots and bound research-run revisions atomically with the existing plan/ranking transactions. Conflicts cannot rebind an old run to a newer goal.
- Conservative `criterion-rule-v2` interprets explicit relations and conditions. Mechanism questions require an explanation, not just a restatement. Exact admissible supported claims, passages and reference identities are checked; adverse evidence remains visible. Research and final selection coverage are distinct. No-run, unknown syntax and unsupported relationships remain explicit; a missing criterion does not magically pass because there is a relevant-looking article.
- The shadow verdict is evaluated after the existing pipeline from private snapshots; it neither replaces public v1 readiness nor writes a second package. The evaluator-only hidden rubric is not passed into planning.

## Matched benchmark

The 28 synthetic trials retain the exact original dataset digest and 119-outcome denominator. [Machine-readable shadow summary](learning-work-order-03-shadow-summary.json) includes each arm, outcome stage, normalized plan/criterion counts and raw-report hash. The final report was generated from the clean committed code with no LLM calls or live acquisition.

| Metric | Original legacy | 02 candidate | 03 candidate |
| --- | ---: | ---: | ---: |
| Delivered required outcomes | 35/119 | 63/119 | 63/119 |
| Macro essential coverage | 32.62% | 57.50% | 57.50% |
| Initial metadata-only slots | 140 | 0 | 0 |
| Repeated initial links | 190 | 96 | 96 |
| Exact citation validity | 61/61 | 108/108 | 108/108 |
| Technical v1 ready | 18 | 23 | 23 |
| Incomplete technical ready | 15 | 15 | 15 |

All 28 gains from 02 remain; no historical delivered outcome was lost. The source distribution still loses six required seeded outcomes under specialist/lead augmentation (one experiment, five inference outcomes). This remains a promotion blocker.

The first conservative parser draft produced 21 unassessed / 4 incomplete / 3 complete plans; adding controlled inheritance, temporal questions and explicit scope improved diagnostic coverage to **7 unassessed / 18 incomplete / 3 complete**. This is not an improvement in delivered educational content. Across the 28 plans the final parser represents 119 facets, 70 pending clauses and 21 promised session facets. Three promised facets pass research and delivered criteria. Eleven plans have no bound run; six research runs have no objective binding (legacy/exploration/direct work is not assigned a fake learner goal).

| Topic | Complete | Incomplete | Unassessed |
| --- | ---: | ---: | ---: |
| Understanding quarks | 3 | 4 | 0 |
| Inference engineering | 0 | 0 | 7 |
| AI verification | 0 | 7 | 0 |
| Queue redelivery | 0 | 7 | 0 |

The separate hidden clause-cue recall diagnostic now reports 35 mapped, 77 pending and 7 absent out of 119 annotated outcome instances (initial draft 14 mapped, 98 pending, 7 absent). Cue recall is not entailment and is not used to optimize the parser against benchmark answers. Missing independent audits were absent from the actual verification goal; they are not fabricated by planning.

### Why the gate is still conservative

The inference request names several concepts but leaves their relationships and intended depth open. Definition/example proposals preserve that scope without labelling an incomplete course as a finished session. In 04, these can guide **local** query groups and provide actionable next steps, but only an explicit, frozen required facet can be considered promised. The elementary quark definition is assessable; other parent outcomes remain pending or deferred. A complete scoped definition is not a completed broad quark goal. Verification preserves the governing use relation and purpose; a mere mention of logging or regression tests does not satisfy the mechanism. The queue causal request keeps the requested trigger and full effect; paraphrases not supported by the deterministic relation rule stay missing/uncertain until independently reviewed. This conservative rule has known false negatives and is not an end-to-end pedagogical judge.

Sample normalized private diagnostics for a synthetic seed run: quarks has 5 parent facets, 3 pending clauses, 1 promised facet and 1 research/delivery supported facet. The queue seed run has 1 promised facet but 0 exact supported links. Neither report silently broadens or rewrites the requested objective to fit available retrieval.

## Verification and reproducibility

All ten focused tests passed. The final clean-tree local check passed formatting, typed lint, module boundaries, typechecks and builds, with 61 unit and 81 integration tests. Startup/shutdown/restart smoke passed; all 28 desktop/mobile browser E2E tests passed (170 total). The independent [Foundation checks](https://github.com/Keshav-Aneja/baymax/actions/runs/53184413826) succeeded on the exact remote tree. Both legacy and candidate matched Phase 0 runs completed all twenty fixed cases, with no quality or safety regressions. The candidate delivered 56/56 essential findings with 64/64 exact citations; the original legacy control retained 63/63 citations. No live model/provider calls were made.

```sh
# Authorized disposable PostgreSQL 17 + pgvector database.
node --import tsx --test tests/unit/knowledge-opportunities/objective-plan.test.ts tests/unit/research-curation/criterion-support.test.ts tests/integration/research-curation/objective-snapshots.test.ts
node --import tsx scripts/evaluate-learning.mts --treatment phase03 --baseline docs/evaluations/learning-synthetic-v1.json --output data/research-evaluation/phase03-recheck.json
node --import tsx scripts/evaluate-research.mts --treatment phase03 --baseline docs/evaluations/phase-0-quality-fixes.json --output data/research-evaluation/phase03-phase0-recheck.json
npm run check && npm run smoke && npm run test:e2e
```

Rollback selects legacy treatment for new work and preserves historical objective snapshots. Do not reinterpret snapshots with a newer parser. Next: [targeted retrieval and missing-criterion repair](../../Baymax-learning-engine-specs/04-targeted-retrieval-and-gap-repair.md), with strict authorization, per-run allowances and actual support rather than merely new documents as the definition of gain.
