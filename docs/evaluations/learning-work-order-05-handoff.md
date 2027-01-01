# Learning engine work order 05 — whole reviewed units and independently validated lesson handoff

**Status:** Candidate behavior implemented and evaluated offline. A nonempty research package does not establish learner readiness, mastery or learning retention. Default application behavior remains legacy.

Evaluated code: [8e9a06aa](https://github.com/Keshav-Aneja/baymax/commit/8e9a06aaaf3ff0b768e24df4d8ecbc07a71ac075), local commit `f61cee6fdb89045af18422cae7e936d9455d1d7d`, exact tree `b91647b0675643a94877d7a5fd1e8bb73b721cb9`. [Work order 05](../../Baymax-learning-engine-specs/05-lesson-selection-and-handoff.md) · [ADR 0028](../adr/0028-reviewed-lesson-selection-and-private-handoff.md) · [Work order 04](learning-work-order-04-handoff.md).

## Implementation

- Newly produced candidate atoms estimate difficulty from content, not research effort. Unknown stays unknown in the new teaching fit; historical atoms, original claims and evidence references remain immutable. The existing hard provenance, relevance, factuality, exclusion, mastery/due review, conflict and prerequisite gates are shared by old and new selectors.
- A read-only TeachingMaterials port returns approved owner/run/revision-scoped material and exact check bindings. Empty is the safe default. Reviewed visible statements each bind to admissible claims and exact source versions; the content-revision digest pins the approved text, check and dependency identities. A reviewed linkage cannot turn an unrelated statement into an elementary definition.
- Select whole checked groups with gain per minute, fair ranked rounds, validated preparation and dependency closure, stable normalized content ties, no atom reuse and a single improving swap. Review time counts all visible explanation, examples and checks; deterministic allocation preserves the exact v1 integer sum. Each run has separate research coverage, selected coverage and ready/partial/blocked verdict. No fabricated check.
- Migration 16 stores all run decisions in the same transaction as package, run transitions, freshness and any permitted memory, using exact owner/run→package FK identity. A useful internal partial is retained, but binary v1 inspection, direct curate and handoff all suppress it; no partial or blocked package creates public memory. Rollback cannot resurrect a partial through the old permissive path.
- Owner-only `POST /api/v1/research/runs/:id/lesson-handoff` returns strict contract v2. The read gate independently reloads original artifacts, pinned material/check revisions, current learner, source versions and permitted preparation, reconstructs the exact sequence and minute allocation, checks run completion, and rechecks current context. It returns safe unit references, gaps and session statuses rather than answer keys or private fit. A multi-run package cannot silently omit its declined run.
- The separate shadow treatment compares candidate research artifacts before learner validation, deriving a private purely computed lesson verdict without writing another package. Phase06 will wire approved local materials and the actual check/lesson journey to this gate; phase05 alone does not auto-author or approve lessons.

## Matched evaluation: research sufficiency is not learner readiness

The same committed revision, frozen dataset digest and 28 trials (119 original required outcomes) were used. [Machine-readable matched rows](learning-work-order-05-handoff-summary.json) include the v1/v2 distinction, reason breakdown and raw-report hashes.

| Metric | 04 technical control | 05 shadow technical research | 05 approved-material gate (empty default) |
| --- | ---: | ---: | ---: |
| Delivered source-backed outcomes | 69/119 | 69/119 | 0/119 learner-delivered |
| Macro outcome coverage | 61.07% | 61.07% | 0% learner-delivered |
| Technical ready responses | 23 | 23 | 0 |
| Learner blocked responses (actual v2) | Not assessed | Shadow only | 23 |
| No opportunity | 5 | 5 | 5 |
| Supported research facets | 5 | 5 | 5 |
| Selected supported facets | 5 | 5 technical | 0 learner |
| Unique version charges | 113 | 113 | 113 |
| Initial slots / repeated links | 201 / 90 | 201 / 90 | 201 / 90 |
| Exact citation checks on research artifacts | 116/116 | 116/116 | 116/116 |

**Do not treat the learner-delivery zero as a retrieval regression or silently pretend that 69 technical outcomes were taught.** Phase05 shadow preserves the prior technical evidence delivery. The actual gate correctly refuses to serve all 23 unreviewed runs. The 23 shadow learner decisions and the actual 23 private decisions/v2 responses agree: 12 inadequate-support, six unparsed objective, five no-check. The five no-opportunity outcomes do not create fake sessions. No paid/model calls, no new source requests and no changes to original historical reports.

Reviewed positive controls deliberately use test-only source-backed questions and approved material, rather than the empty default: a definition-plus-mechanism session is ready with both groups and checks; under a two-minute budget its independently viable definition is partial and the rest deferred; removing approval blocks delivery; changing check/text revision, profile or evidence source version invalidates an old result. A mixed session returns a partial learner result for the reviewed run and no content for the declined run, with binary v1 suppressed for both. The controlled 100-run-ID definition probe passes 100/100 with the same introductory difficulty across all research depths. A tiny exhaustive oracle confirms the improving swap, complete outcome preservation and time cap. These are deterministic application tests, not a human learner effectiveness study.

### Resource and latency

One local replay sample: 04 technical median/p95 1,177/1,793 ms; 05 shadow 985/1,821 ms; actual learner-gated run 1,652/2,878 ms. Document charge, acquisition and model budgets remain identical. The extra independent serving validations have measurable local cost (observed active p95 about 60.5% higher than the immediate technical control); this does not meet the provisional +20% promotion bar. A scoped fast-fail for already blocked binary v1 paths can avoid repeating expensive validation while preserving full independent v2 rechecks. Measure separately and optimize in the session integration, do not weaken the current gate. Timing is a single local sample, not a production SLA.

### Original three-topic captured response replay

All nine archived arms were replayed as shadow research without any provider/model requests. Relative to 04, gateway cold still gives 2/3 technically ready, augmented 3/3; verification cold remains without accessible usable evidence. With content-only difficulty, selected attribution counts rise from 10 to 15 for cold inference and from 10 to 17 for cold quarks. Augmented counts are 11 verification, 15 inference and 16 quarks (previously ten each). More selected source reports are not proof of more useful knowledge, and no actual learner-ready claim follows. The active learner gate requires approved material/checks first.

## Verification

All eight focused tests passed. The independent [Foundation checks](https://github.com/Keshav-Aneja/baymax/actions/runs/53191341020) succeeded on the exact remote code. Both legacy and phase05-shadow Phase0 research evaluations retain 56/56 essential extraction/delivery, 63/63 citations, 58/58 retrieval recall, 60/60 question records and zero quality/safety violations (candidate precision 60/61 vs 60/62 legacy). Local formatting, typed lint, architecture boundaries, typechecks and builds passed; all 71 unit, 87 integration and 28 desktop/mobile browser tests passed (186 total). Compiled startup, scheduler, shutdown and restart smoke passed.

```sh
node --import tsx --test tests/unit/research-curation/lesson-selection.test.ts tests/integration/research-curation/lesson-handoff.test.ts
node --import tsx scripts/evaluate-learning.mts --treatment phase05-shadow --baseline docs/evaluations/learning-synthetic-v1.json --output data/research-evaluation/phase05-shadow-recheck.json
node --import tsx scripts/evaluate-learning.mts --treatment phase05 --baseline docs/evaluations/learning-synthetic-v1.json --output data/research-evaluation/phase05-learner-recheck.json
node --import tsx scripts/evaluate-research.mts --treatment phase05-shadow --baseline docs/evaluations/phase-0-quality-fixes.json --output data/research-evaluation/phase05-phase0-recheck.json
npm run check && npm run smoke && npm run test:e2e
```

Private material/checks and approval state must not enter public memory, source reports or the evaluation denominator. Independent usefulness, transfer, retention, locked-topic study and production latency gates remain unmeasured, and 04 same-revision specialist augmentation still loses three required outcomes versus seed. Rollback disallows learner serving and retains binary v1 suppression of stored partial/blocked candidates. Next: [one complete learner journey, reviewed material authoring, assessment and recommendation](../../Baymax-learning-engine-specs/06-learner-journey-and-recommendations.md).
