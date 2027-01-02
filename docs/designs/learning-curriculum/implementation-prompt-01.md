# Implementation prompt — Work Order 01

Copy this Markdown into the implementation session.

## Assignment

Implement [Work Order 01, Curriculum before research](01-curriculum-planning.md) in Baymax. Deliver a working local candidate that turns a broad goal into an editable multi-week roadmap, expands the first study week, and binds its first usable study day to the existing session objective planner. Cover the normal HTTP and browser entry points. Work Orders 02–05 are separate implementation tasks.

Read [AGENTS.md](../../../AGENTS.md), [backend architecture](../../backend-architecture.md), the [ADR index](../../adr/README.md), [ADR 0026](../../adr/0026-learning-objective-snapshots-and-shadow-coverage.md), [proposed ADR 0038](../../adr/0038-versioned-learning-curricula.md), and the [series index](README.md). Inspect the current learning planner, objective binding, learner context and prerequisite model, persistence migration conventions, treatment selection, and learning UI before editing. Use the next unused migration number if this work requires one.

## Product behavior

1. Let the learner provide a goal, duration in weeks, study days and minutes, and an optional project preference. Show the finish line, assumptions about preparation, milestone order, completion criteria, estimated time, and required work that cannot fit. Return a scoped clarification or pace/scope alternatives when needed.
2. Display one expanded study week, with one or two connected concepts, a practice activity, and a check per planned study day. Keep the later milestone outline visible. A demonstrated prerequisite can be waived only when the referenced learner evidence meets current policy. An assumed prerequisite needs a bridge or explicit diagnostic.
3. Let the learner edit the available time and scope before confirmation. A failed or stale confirmation returns an actionable state. Confirmation saves the exact revision and produces a private binding from the first usable study day to an immutable `ObjectivePlan`. The existing session planning contract continues to operate for existing callers.
4. Support the complete workflow with an empty research corpus and network access disabled. Use the offline structured proposal path described below.

## Pilot fixture

Use the goal “I want to understand how a persistent bot differs from an agent chat and learn to build my own team of bots.” Set 16 weeks, five study days per week, and 120 minutes per study day for the initial fixture. Define the long-run finish line as a bounded team that accepts authorized synthetic tasks, verifies results, recovers, and escalates exceptions. The roadmap progresses from one working bot through reliable operation and coordinated workers to a bounded pilot.

The first week leads to a local read-only worker whose accepted synthetic event is deduplicated and whose task finishes after the initiating client disconnects. Plan concept, practice, and check activities that progress from the event lifecycle to durable acceptance, a worker, and a combined demonstration. Use a fresh synthetic event or changed retry timing in a check. Use the fixture as an offline input and reference rubric. For the time-edit case, reduce the study budget and demonstrate visible deferral or a feasible narrower plan. Use additional non-bot fixtures to prove that scheduling and validation are general.

## Implementation sequence

1. **Freeze candidate controls.** Record current one-session planning behavior, including a normal path without curriculum configuration. Add a reviewed curriculum fixture, a general non-bot goal, and inputs that lack prerequisites, have ambiguous scope, or cannot fit the budget. Express expected criteria and ordering independently of planner-generated proposals.
2. **Design scoped contracts.** Add schema-first private curriculum proposals and browser-safe draft/read projections, following existing identity and schema conventions. Distinguish a valid draft, a clarification, and a capacity conflict. Capture stable outcomes, prerequisites, estimates, session bounds, backlog, learner-context version, and policy version. Derive owner scope from server authority. Parse requests and rows at their boundaries.
3. **Implement deterministic validation and packing.** Add a Knowledge Opportunity curriculum module. Validate referential integrity, acyclic dependencies, ordering, current evidence waivers, mandatory goal coverage or visible deferral, and minute/duration limits. Keep a typed proposal port and wire a local reviewed input or injected fake in backend bootstrap. Use that path to exercise the product with more than the bot fixture. Keep raw goals, test answer keys, and the profile out of outbound calls. Add no live provider configuration.
4. **Persist and bind.** Add consumer-owned repository operations and an additive migration. Persist the owner-scoped revision, compare and set the current pointer, and bind the exact first-day objective as part of the appropriate atomic confirmation boundary. Choose and document how the prepared objective and curriculum revision are checked at commit. Exact retry returns the stored result, changed reuse conflicts, and a stale concurrent request cannot replace the winner. Preserve stable IDs across equivalent revisions and retain original goal and previous session bindings. Validated structured criteria may fill gaps where the existing parser cannot represent an ordinary-language mechanism.
5. **Expose the workflow.** Add candidate routes and a React entry in the existing learning area. Keep authorization, feature controls, and error mapping at the established boundaries. Show the outcome, milestone and week order, daily activities and estimated minutes, and clarifications and backlog. Editing the plan should reveal meaningful changes before confirmation. The UI uses the browser-safe contract.
6. **Verify and report.** Cover the local unit, PostgreSQL/HTTP integration, and browser acceptance cases. Run `npm run check`, `npm run smoke`, and `npm run test:e2e` with the supported Node version and disposable PostgreSQL plus pgvector. Report actual results, decision rationale, schema impact, remaining limitations, and the entry conditions for Work Order 02. Follow the existing baseline and candidate separation.

## Required acceptance cases

| Case | Observable result |
| --- | --- |
| New learner creates the bots roadmap on an empty corpus | Complete milestone outline and a feasible first week. Zero research reservations and outbound calls. |
| Learner already demonstrated a relevant prerequisite | A valid evidence waiver or a shorter bridge, with the reason visible. |
| Too little time or a missing requirement | Explicit clarification or feasible alternatives and an inspectable backlog. |
| Invalid proposal with duplicate IDs, a cycle, or out-of-budget activities | Rejected at the application boundary without advancing the current revision. |
| Confirm is interrupted, replayed, or submitted from two tabs | Atomic revision and binding, exact retry recovery, and a clear conflict on a stale or changed request. |
| Another owner requests the draft or confirmation | No curriculum, objective contents, or existence details are exposed. |
| A confirmed plan is edited after a session was bound | A successor revision for future work. Historical session references still identify the original revision. |
| Candidate is disabled | The existing learning planner functions with its existing contracts and configured behavior. |
| Unfamiliar non-bot goal | The same validation and packing path produces a prerequisite-ordered schedule without relying on bot-specific milestones. |

Use root `tests/{unit,integration,e2e}/<engine>/` for coverage and root `tests/support/<engine>/` for fixtures. Preserve test cache coverage. Call out which tested workflow uses reviewed local inputs or fakes. Add no production rollout, lesson authoring, curriculum-driven acquisition, or adaptive progression in this work order.
