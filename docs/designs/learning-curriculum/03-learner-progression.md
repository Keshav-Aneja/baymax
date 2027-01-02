# Work order 03 — Let learner evidence change the next session

**Status** — Proposed. [Series index](README.md) · [Reviewed lesson authoring](02-reviewed-lesson-authoring.md) · [ADR 0040](../../adr/0040-outcome-guided-curriculum-progression.md)

[Implementation prompt](implementation-prompt-03.md)

## Outcome

Baymax recommends a next session that follows from what the learner demonstrated. The pilot can advance to a dependency-ready outcome, bridge a missing prerequisite, or offer a fresh application of the same outcome. The learner sees why that route was chosen and can adjust the pace or choose another eligible activity.

## Evidence and decision rules

- Keep session completion, formative check results, successful application to an unfamiliar task, and delayed recall distinguishable. Continue using the existing assessment authority for application profile changes. A reading event, self-report, or new question ID alone cannot establish transfer or satisfy an assessed prerequisite.
- A progression decision pins the curriculum and lesson revisions, stable outcome and criterion IDs, evidence references, rubric revision, resulting route, and policy version. An outcome mapping can carry evidence forward across curriculum revisions only when the assessed meaning and level stay equivalent and current policy accepts the source evidence. An old result remains attached to the original session.
- For the pilot, advance when the reviewed completion rule for the current outcome is met, required prerequisites have current evidence, and no essential criterion is unresolved. A confirmed missing prerequisite produces a bridge. An incorrect application, uncertain grade, or lack of a fresh suitable check produces a fresh practice offer or an explicit pending state. Repeated failure on an item returns a different checked scenario. A correct formative result can unlock an eligible next activity under the scoped completion rule. Durable concept mastery still requires the shared assessment policy.
- Use deterministic policy over authoritative assessment events and explicitly reviewed pilot exercise results. Existing multiple-choice events remain formative. For a practice task or short written explanation, capture restricted pilot evidence with the task variant, attempt time, hint usage, rubric scores, and reviewer attestation. A pilot result may guide its own curriculum through an owner-scoped reviewed binding. Any later integration of new assessment types into the shared knowledge model needs its own contract and policy review.
- Schedule future study days within the learner's remaining time. Preserve completed sessions and pinned in-progress sessions. Offer an eligible alternative when the desired bridge has no approved material. A missing bridge can create a preparation request that follows the existing research authorization rules. Eligibility and serving continue to recheck current learner context, source rights, and material freshness even when a decision is cached.

### Pilot examples

| Learner evidence | Next session |
| --- | --- |
| Explains why an acknowledgement can be lost, deduplicates events, and passes the unseen retry exercise | Move to worker state and recovery |
| Handles the normal path but cannot identify which state survives a restart | Offer the prerequisite on durable versus in-memory task state |
| Passes the original test after seeing the answer, with no unaided result | Offer a fresh scenario with a different delivery order |
| Misses a study day | Reschedule remaining work and keep the knowledge state |

## Ownership and durable transitions

Learning Sessions computes a recommendation using approved units and authoritative results. Extend its existing recommendation policy where it already considers review deadlines, misconceptions, and prerequisite bridges. The curriculum engine owns schedule revisions and consumes a small validated progression signal through backend composition. The preference engine remains the authority for shared knowledge evidence and review dates.

Use a stable decision key over owner, curriculum revision, input evidence identity and policy revision. Repeat requests return the recorded decision when it is still eligible. Record a decision before offering to apply it. Applying it compares the expected curriculum revision, verifies the decision and current evidence, and commits the successor schedule atomically. An interruption after assessment commit is recoverable by re-reading that event. A later result or a concurrent reschedule triggers a fresh decision against the current revision. Keep unauthorized attempts and answer keys outside progress projections and telemetry.

## Learner evaluation

1. Design rubrics and novel tasks before seeing pilot responses. For verification, use a different implementation and failure. For KV caching, change the token budget and workload and ask for arithmetic plus an explanation. For quarks, ask what a new observation supports and what is inferred. Separate development scenarios from a locked topic set and store private grading keys outside authoring inputs.
2. Compare implementation arms with the same evidence, declared time budget, and target outcomes. First compare the reviewed lesson with a strong one-pass reviewed lesson to isolate teaching. Then compare adaptive sequencing with the same reviewed material offered on a fixed schedule to isolate progression. Use randomized assignment or counterbalanced comparable topics, a prior-knowledge check, and graders blinded to treatment. Treat the first small study as feasibility and agree on sample size and a minimum meaningful gain before a promotion study.
3. Score an immediate unfamiliar task before showing answers, then use a fresh unaided task around day seven. Record assistance, completion, result uncertainty, and time. Report authorized-session availability, attrition and denominators at each step, rubric agreement, and uncertainty around the difference. Report time and learner performance together. Existing synthetic coverage and independent model verdicts remain separate.

## Implementation and acceptance

1. Add deterministic recommendation and schedule integration tests for all routes, objective revision drift, prerequisite eligibility, and missed days. Unit-test that completion, repeating a question, and switching IDs alone yield no transfer claim.
2. Exercise repeated submissions, partial failure after a committed result, owner isolation, two tabs competing to update a roadmap, and policy rollback on PostgreSQL. Return the latest authoritative schedule where a replan loses its revision race.
3. Add a browser journey through two distinct learner trajectories. A successful attempt advances. A prerequisite gap offers a reviewed bridge, and completion of that bridge restores an eligible route to the original objective.
4. Record a feasibility run with blinded grading. Advance toward a rollout only after a held-out comparison provides a useful transfer or retention gain at an acceptable time cost and reports how many learners actually received the intervention.

**Exit evidence** — Baymax reliably recommends different next sessions for different demonstrated needs. The pilot can measure actual application without turning presence, reading, or test response IDs into mastery.

[Existing recommendation policy](../../../packages/learning-session-engine/src/modules/sessions/recommendation.policy.ts) · [Existing transfer attempt policy](../../../packages/learning-session-engine/src/modules/sessions/transfer.policy.ts) · [Assessment boundary](../../adr/0029-owner-reviewed-material-and-session-boundaries.md)
