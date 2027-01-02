# Implementation prompt — Work Order 03

Copy this Markdown into the implementation session.

## Assignment

Implement [Work Order 03, Learner progression](03-learner-progression.md). Use approved sessions and authoritative assessment evidence to recommend advancement, a prerequisite bridge, or fresh practice. Let the learner apply a validated recommendation to the future curriculum schedule. Deliver a reproducible evaluation protocol and an offline rehearsal. Real participants and data collection require their own authorized study.

Read [AGENTS.md](../../../AGENTS.md), [backend architecture](../../backend-architecture.md), the [ADR index](../../adr/README.md), [ADR 0026](../../adr/0026-learning-objective-snapshots-and-shadow-coverage.md), [ADR 0029](../../adr/0029-owner-reviewed-material-and-session-boundaries.md), and [proposed ADR 0040](../../adr/0040-outcome-guided-curriculum-progression.md). Verify the first two work-order handoffs. Inspect the existing recommendation, session result binding, transfer-attempt policy, authoritative assessment event, and curriculum confirmation path.

## Pilot trajectories

- A learner explains why an event acknowledgement may be lost and passes a fresh duplicate-delivery exercise. Offer the dependency-ready worker recovery session.
- A learner implements the normal path but cannot explain which task state survives a restart. Offer a reviewed preparation bridge and re-evaluate the original outcome after the bridge.
- A learner answers after seeing a hint or repeats the same exercise successfully. Offer a fresh practice variant and record the assistance. Keep the attempt separate from independently demonstrated application.
- A learner misses a day or an approvable bridge is unavailable. Preserve prior evidence and show a feasible reschedule, an eligible alternative, or a pending preparation state.

## Implementation sequence

1. **Freeze decision and evaluation fixtures.** Give each pilot outcome reviewed completion criteria and fresh task variants, including different event timing or state transitions. Define which evidence is formative, unaided application, or delayed review. Use the verification, KV caching, and quarks examples for development only. Select disjoint locked topics and keep their task variants and grading keys outside authoring inputs.
2. **Represent authoritative inputs.** Consume existing approved material and persisted results through the session boundary. If the pilot needs written or practical evidence, allow only an authenticated reviewer to attach it to the exact outcome, task, session and rubric. Store attempt time, assistance and rubric outcomes. Keep pilot observations scoped to the curriculum. Shared knowledge changes follow the existing assessment authority.
3. **Compute and save a recommendation.** Extend the existing recommendation policy where it already prioritizes suitable reviewed units. Use pure rules over expected criterion coverage, preparation, current eligibility, and available time. Produce a route, reason, evidence references and policy version with a deterministic decision key. Include uncertainty as a pending or practice route. When needed, distinguish missing content from missing competence.
4. **Apply to future sessions.** Pass a minimal validated signal through backend composition into Knowledge Opportunity. Verify the current curriculum revision and evidence on application, save the successor schedule atomically, and retain exact historical or in-flight bindings. Recover a result already committed if a later step is interrupted. Keep a reviewable explanation in the learner UI and a scoped alternative when the proposed unit becomes unavailable.
5. **Rehearse the study.** Check assignment, task variants, scoring, and reporting with synthetic participants. Specify same-evidence and same-time comparisons for reviewed versus strong one-pass teaching, then adaptive versus fixed sequencing using the same approved content. Include prior knowledge, unaided unfamiliar tasks, a different delayed task around day seven, blinded grading, uncertainty, available sessions, and attrition. Record what the rehearsal verifies and what requires real learner data.

## Required acceptance cases

| Case | Observable result |
| --- | --- |
| A correct unfamiliar application and a preparation gap | The normal browser journey produces different next sessions supported by the reviewed evidence. |
| Completion only, hint use, a repeated item, or a merely different question ID | No transfer success or durable mastery is inferred from those signals. |
| A prerequisite bridge is completed | The original outcome becomes eligible when the authoritative result supports it. |
| A result commits before the schedule write fails | Retrying recovers the recommendation from the same event with no duplicate application. |
| Two tabs apply decisions, or a prerequisite or approval becomes stale | One valid revision update. Stale decision or unit is re-evaluated or withheld. |
| A different owner requests the attempt or pending schedule | The request reveals no private evidence, grade notes, or answers. |
| A pilot exercise yields an uncertain grade | The evaluation retains it as uncertain and reports its effect on denominators. |

Run unit, PostgreSQL integration, and browser acceptance checks under the root test hierarchy. Then run `npm run check`, `npm run smoke`, and `npm run test:e2e` with the supported runtime. Handoff the exact routing rules, duration and support of the pilot, evaluation rehearsal results, and the approval and sample requirements before any learner-value claim.
