# Work order 01 — Plan the curriculum before research

**Status** — Proposed. [Series index](README.md) · [ADR 0038](../../adr/0038-versioned-learning-curricula.md)

[Implementation prompt](implementation-prompt-01.md)

## Outcome

Given a broad goal, the learner can see the finish line, prerequisite order, weekly milestones, and a realistic first week. They can edit the pace or scope before confirming the plan. The same goal and weekly availability can yield a different first week when the learner has demonstrated relevant preparation.

The current `LearningPlan` allocates intents within one time budget of up to 180 minutes. Keep that contract for session planning. Add a curriculum that says which outcomes should be reached across study weeks and maps the next study day to the existing objective planning boundary.

## Product flow

1. Capture the goal, available weeks, study days and minutes, and an optional project preference. Reuse relevant demonstrated knowledge and respect learner exclusions. Show assumptions about prerequisites and pace. If the time budget cannot support the requested scope, offer a smaller finish line or a longer schedule and keep omitted work visible.
2. Propose outcomes with observable success conditions. Walk back from the finish line to prerequisites and schedule milestones in dependency order. A foundational session can satisfy a prerequisite, and trusted prior evidence can support a skip. An unconfirmed prerequisite receives a bridge or diagnostic.
3. Show all milestone titles, expected artifacts, and estimated effort. Detail the first week with one or two connected topics, practice, and a check per study day. Reserve a study slot for integration or catch-up when the weekly budget permits. Future weeks expand as the learner progresses.
4. Let the learner revise an outcome, move optional work, or change the pace. Explain dependency conflicts before confirmation. On confirmation, persist the revision and hand the next study day's promise to the existing objective planner. The roadmap works with an empty research corpus.

### Bot curriculum example

| Milestone | Artifact | Observable pass condition |
| --- | --- | --- |
| One working bot | Local fixture gateway, task store, worker, and visible result | The same event creates one task, and processing completes after disconnection |
| Reliable operation | Persisted task lifecycle and recovery tests | A stopped worker can resume synthetic accepted work without a duplicate result |
| Coordinated workers | Shared ledger and scoped handoffs | A worker picks up a dependent task only after the required artifact is available |
| Bounded pilot | Check results, supervision rules, and a recovery demonstration | The team completes a synthetic workflow and escalates a case outside its policy |

An early study day can allocate 15 minutes to event identity, 35 to implementing deduplication, and 10 to predicting and testing the effect of a retry after a lost acknowledgement. A schedule that cannot fit that day should split it at a meaningful checkpoint.

## Contract and ownership

- Knowledge Opportunity owns curriculum planning in a curriculum module adjacent to the learning planner. Contracts, backend routes, UI, and persistence have matching feature scope. The curriculum service consumes a minimal versioned learner context through the existing boundary and exposes only learner-safe projections.
- A curriculum has an owner-scoped stable ID and a current revision. An immutable revision holds the original goal, confirmed finish line, input budget, assumptions, planning policy and learner context versions, milestones, and the expanded study week. Outcomes have stable IDs, required or optional priority, observable completion criteria, prerequisite IDs, and estimated effort. Study days have relative week and day, ordinal, outcome references, concept/review/practice/check activities, and minute allocations.
- Represent proposal results as a draft, a clarification with specific missing inputs, or a capacity conflict with scoped alternatives. Validate a closed acyclic prerequisite graph, teach-before-use ordering or a valid scope-specific evidence waiver, explicit backlog, no duplicate IDs, and total day and week time. Deterministic packing validates or schedules the proposal. Keep content-authoring failure visible.
- Curriculum confirmation uses an idempotency key and expected current revision. Persist the immutable revision and update its current pointer in one transaction. An exact retry returns the stored result. A changed replay or stale competing update conflicts. A future edit produces a successor revision, with stable outcome IDs carried forward only when their meaning is unchanged.
- The existing `ObjectivePlan` stays the exact session promise. A study-day link pins curriculum revision, outcome IDs, and the bound objective revision. The current deterministic parser may leave an ordinary-language goal pending. For the pilot, accept reviewed structured criteria through a candidate planning path, validate them and preserve the original wording. A model proposal can enter only through a typed planner port, initially a fake or authorized local review input.

## Implementation and acceptance

1. Freeze the pilot input, a human-reviewed reference curriculum, and adversarial fixtures for an unknown prerequisite, missing goal clauses, and insufficient time. Score milestone ordering, measurable outcomes, effort, and original-goal preservation.
2. Implement invariant validation, stable ID handling, and schedule packing. Wire a fake structured proposer through Effect. Unit-test duplicate IDs, cycles, waivers tied to current evidence, time overflow, and optional work deferral.
3. Add owner-scoped storage and draft, confirmation, and read operations. Check concurrent confirmations, exact retries, cross-owner reads, stale contexts, and rollback. Select the candidate at the composition root.
4. Show the roadmap and first week in the existing learning surface. In a browser test, create the bots curriculum with an empty corpus, edit the available time, confirm, and inspect the first day's bound promise. Assert zero research reservations and no provider dispatch.

**Exit evidence** — The pilot and several non-bot development goals yield editable dependency-closed plans. Independent reviewers can trace each required milestone to the original goal and identify what the learner must demonstrate. Poorly scoped goals remain visibly unresolved. The team can inspect the reason for every deferred outcome.

## Alternatives

A fixed 16-week template is a useful control for the prototype. It cannot express different preparation or time constraints. Generating every day in advance offers a bigger preview and increases revision cost once checks reveal gaps. A full milestone outline with one expanded week gives the learner enough detail to start and keeps near-term work tractable.

[Current learning contracts](../../../packages/contracts/src/knowledge-opportunities/learning.ts) · [Objective snapshots](../../adr/0026-learning-objective-snapshots-and-shadow-coverage.md)
