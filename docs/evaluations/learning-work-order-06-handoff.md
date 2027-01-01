# Learning engine work order 06 — a reviewed learner journey

**Candidate only:** the default runtime is still legacy. No production providers, new model calls, auto-approval or public curriculum are enabled. Evaluated code: [cfaa4bd](https://github.com/Keshav-Aneja/baymax/commit/cfaa4bd3909ad5cd316ce126516a08d44716b67e), exact tree `71d4f5b4621349c974bc413f6cd1e53ca5dc34f1`. [Work order 06](../../Baymax-learning-engine-specs/06-learner-journey-and-recommendations.md) · [ADR 0029](../adr/0029-owner-reviewed-material-and-session-boundaries.md) · [Work order 05](learning-work-order-05-handoff.md).

## Implementation

- Added the isolated Effect learning-session engine with separate material and session services, strict canonical contracts, repository ports and owner-scoped API/adapters. Migration 17 persists immutable reviewed revisions, immutable session bindings and append-only events with composite foreign keys and a unique assessment-event link.
- An owner can register the existing Layer 1 assessment question and import reviewed teaching blocks and exact versioned source spans tied to the objective snapshot. The actual adapter binds them to admissible persisted evidence and checked criterion links. Reviewer-attested paraphrases require a documented relationship mapping, not a fabricated claim. A changed or excluded source, question, review, profile, unsupported/false promise or invalid preparation withholds content.
- Open-causal named-system goals now retain the exact requested effect without inventing its causal mechanism. This enables the synthetic queue example in the spec. The owner explicitly reviews a genuine causal source and question, with no new research or model call. Unsupported causal assertions remain blocked.
- Next-lesson selection uses revalidated units, available time, exclusions, due review, misconception repair, continuation, waiting goals, novelty and scoped feedback. It does not infer mastery from an opened/completed event. The 48-hour waiting-goal escape prevents indefinite continuation of another goal when both have eligible current units; it does not weaken hard gates.
- Scoring remains in Layer 1. The session links only its existing committed authoritative answer, not a client score. A retry with the same answer preserves the original request; answer association is unique and idempotent. A transfer *attempt* requires a fresh question on the same semantic outcome (not proof of correct transfer). Prior question repetition is distinct from recall, which follows existing persisted review dates.
- Added a browser lesson surface with exact evidence and worked examples, radio check, retry, status, feedback and replan. Legacy hides the UI. Changed profile content is withheld, but an already committed answer can be linked against the immutable original binding. No answers in pre-grade payloads or URLs.
- Binary v1 blocked/partial artifacts now fast-fail without redoing all expensive content validation. Positive v1 and all v2 lesson reads still use the independent authoritative gate. There is no bypass of a failed learner handoff.

## Local authoring flow

Set `BAYMAX_LEARNING_TREATMENT=phase06` for a local candidate runtime only. An authenticated owner can register the concept and goal, import an exact permitted source, generate the plan and obtain its immutable objective through `POST /api/v1/knowledge/learning/objective` with `{planId,intentId}`. Register a real question via `POST /api/v1/assessments/questions`. Then `POST /api/v1/learning/materials` accepts the approved material, explicit complete facet criteria, pinned plan version, required concept IDs, evidence offsets/text/version, reviewed question ID, answer evidence and review revision; the test fixture `tests/support/learning-sessions/queue.fixture.ts` is a fully executable synthetic example. Run research/curation, then `POST /api/v1/learning/next` and `/sessions`. Only the owner sees the learning surface. Re-run the local plan and re-review material after a learner/source version changes; old sessions are not silently promoted to the new profile.

## Evidence and learning are separate

Matched offline runs of phase05-shadow control, phase06-shadow and phase06 active gate use the frozen 28-trial, 119-required-outcome matrix. [Machine-readable rows and report digests](learning-work-order-06-handoff-summary.json).

| Metric | 05 shadow control | 06 shadow | 06 actual, no reviewed materials |
|---|---:|---:|---:|
| Technical outcomes delivered | 69/119 | 69/119 | Not a technical delivery arm |
| Macro technical coverage | 61.07% | 61.07% | 0% learner-delivered |
| Technically ready / learner blocked | 23 / n/a | 23 / n/a | 0 / 23 |
| No opportunity | 5 | 5 | 5 |
| Initial lead slots / repeats | 0 / 90 | 0 / 90 | 0 / 90 |
| Unique version charges | 113 | 113 | 113 |
| Exact research citation checks | 116/116 | 116/116 | 116/116 |
| Local elapsed p50 / p95 (ms) | 1384.5 / 3225 | 991 / 2394 | 1129 / 2593 |

The active path's earlier local p95 (2593 ms) is lower than phase05 active 2878 ms, but the timing samples are noisy (concurrent build/test load and different run order); do not interpret this as a production SLA or a passed promotion gate. No budget expansion. The technical earliest-loss counts are unchanged: 39 absent, nine retrieval, two selection, and 69 delivered. Plan the next experiment specifically around the missing permitted source text, not unrestricted web searching.

 The actual phase06 unreviewed matrix correctly withholds all 23 otherwise technically ready trials, with 5 no-opportunity trials, no fabricated teaching content, and all 116 research citations valid. There are 12 inadequate-support, six unparsed and five missing-check decisions. This must not be reported as a retrieval regression or as 69 lessons taught. Only explicit reviewed material can lead to an actual session.

The synthetic queue positive control passes the real API and PostgreSQL path: owner review → research → ready handoff → validated recommendation → session → wrong answer → authoritative misconception evidence → single idempotent association → replan. Reading/completion leaves the profile unchanged, stale source/changed profile and cross-owner use fail closed. Recommendation tests include active goal vs. fallback, time and exclusion, equivalent repetition suppression, alternate misconception response, scoped feedback, due recall after TestClock advancement, transfer classification and goal starvation. These are automated checks, not a study of learning quality.

All nine original three-topic archived arms were replayed with no live requests. Gateway cold remains technically ready for inference and quarks (2/3), but not verification; augmented remains 3/3. Counts measure source-backed technical readiness, not learner readiness. The larger acquisition loss is now the appropriate next offline experiment.

## Verification

Phase0 deterministic candidate remains 56/56 essential findings extracted and delivered, 63/63 exact citations, 58/58 retrieval recall, 60/60 questions, zero quality/safety violations. All 195 local tests passed (76 unit, 89 integration, 30 browser including actual queue teaching, citation reveal, assessment, deliberately lost association response/retry on desktop and phone). Formatting, typed lint, architecture boundaries, all typechecks/builds, startup/scheduler/restart/shutdown smoke passed. The local resource-limited environment required serial Turbo execution and cleanup of stopped disposable databases after an initial resource failure; the actual complete retry was green. Independent [Foundation checks](https://github.com/Keshav-Aneja/baymax/actions/runs/53195786309) started on the exact remote code; pending at report creation.

## Continuation
Before any rollout, obtain independent human review and matched day 7/day 28 retention; 12 development and 24 locked topics cannot be claimed from these synthetic tests. Use work order 07 to test authorized-source acquisition offline next; target the 39 absent outcomes before tackling the nine retrieval and two selection losses. Default stays legacy, and phase06 remains independently selectable.
