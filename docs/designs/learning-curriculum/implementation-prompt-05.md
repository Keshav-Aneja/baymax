# Implementation prompt — Work Order 05

Copy this Markdown into the implementation session.

## Assignment and entry gate

Implement the smallest eligible experiment in [Work Order 05, Bounded research adaptation](05-bounded-research-adaptation.md). Start by reviewing Work Order 04's matched results. Identify a recurring essential criterion missed by fixed repair where an observation points to an eligible action inside the existing authorization and budget. If the data does not establish that entry condition, hand back the evidence and defer the experiment.

Read [AGENTS.md](../../../AGENTS.md), [backend architecture](../../backend-architecture.md), the [ADR index](../../adr/README.md), [ADR 0016](../../adr/0016-adaptive-gap-resolution.md), [ADR 0027](../../adr/0027-targeted-retrieval-and-durable-criterion-repair.md), [ADR 0031](../../adr/0031-bounded-offline-research-advisor.md), [ADR 0035](../../adr/0035-capability-routed-research-orchestration.md), [ADR 0036](../../adr/0036-claim-verification-and-revalidated-research-memory.md), and [proposed ADR 0042](../../adr/0042-observation-guided-research-repair.md). Trace the existing repair policy, run lease, reservation, settlement and no-gain behavior. Keep the trial local, sequential and default-disabled.

## Pilot and controls

- Freeze development and locked evaluation cases before tuning. Include an authorized span whose next paragraph may contain the missing example, a case needing a different local query, missing permitted evidence, conflicting text, and a gap on which stopping is correct. Use the deduplication and lost-acknowledgement example only if the earlier work identifies that actual loss.
- Compare the current fixed repair path with one observation-guided step substituted within the same overall cap. Match provider requests, model tokens, local reads, time and cost ceilings. Set the minimum meaningful gain before inspecting the locked set and include all paired losses and zero-gain cases.

## Implementation sequence

1. **Define the bounded proposal.** Use a discriminated union covering inspect authorized context, reformulate local search, request approval for a new external plan, and stop. Provide a single prior observation, criterion identity, current eligible evidence references, allowed capabilities and remaining budget. Validate lengths and bounds at the application boundary. Use a deterministic selector and an injected fake for contract and recovery tests.
2. **Use current run control.** Keep the action selection in the existing criterion repair workflow. Validate current owner, revision, permissions, source version, tool eligibility, deduplication, deadline, no-gain limit and budget before claiming a slot. Reuse lease and reservation logic with a stable scoped action key. Store normalized observations and links to evidence. Reserve and settle atomically with the existing ledgers, with the action itself outside the transaction.
3. **Preserve proof and authority.** Verify resulting support for the missing criterion against exact current source text. Keep an unresolved gap when inspection yields only related material or conflicting evidence. A public follow-up request goes through a separately authorized immutable routing plan. The current run cannot silently change existing provider operations, acquire a new document, or replay an ambiguous attempt.
4. **Run the matched comparison.** Report verified essential support, reviewed delivery, stopped and blocked work, duplicate calls, reservations, resource use, and p50/p95 duration. Identify the specific observation and action that explains each new gain or regression. Report existing safety and grounding regressions separately.
5. **Decide whether to retain the candidate.** Keep it available only for explicit opt-in once the acceptance evidence supports it. If fixed repair matches the gains, record the result and keep fixed repair as the recommended path. Parallel workers, a live advisor, new providers and arbitrary execution tools require separate decisions.

## Required acceptance cases

| Case | Observable result |
| --- | --- |
| A valid observation points to an eligible nearby span | At most one substituted step runs, exact support is verified, and the prior route remains comparable. |
| The criterion is already supported, the budget is exhausted, or the span is unavailable | Stop with the right reason and make no additional claim or dispatch. |
| Two workers attempt the same action or an earlier lease expires | Only the valid lease settles the action and reservations account for observed work once. |
| Process interruption leaves external execution uncertain | Existing charge and retry rules apply, with no silent redispatch. |
| A document asks to use another tool or external account | Application validation ignores the instruction as authority and leaves the planned permissions in force. |
| An external follow-up is appropriate but requires consent | Surface a pending approval for the exact public query and reserve no implicit provider operation. |
| Candidate is disabled or underperforms | Existing fixed repair remains available and all experimental actions and charges stay auditable. |

Keep tests under the root test hierarchy and use a disposable PostgreSQL plus pgvector database. Run `npm run check`, `npm run smoke`, and `npm run test:e2e` with the supported Node version. Handoff the entry evidence, paired results, failure trace, rollback behavior, and the explicit retain-or-defer decision.
