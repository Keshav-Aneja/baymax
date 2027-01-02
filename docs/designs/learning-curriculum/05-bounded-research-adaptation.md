# Work order 05 — Adapt research where the evidence warrants it

**Status** — Proposed, contingent on the earlier work. [Series index](README.md) · [Session research](04-session-research.md) · [ADR 0042](../../adr/0042-observation-guided-research-repair.md)

[Implementation prompt](implementation-prompt-05.md)

## Entry decision

Start only when work order 04 shows a recurring important gap after its fixed repair path, with an eligible action that could realistically resolve it. For each selected development case, record the missing criterion, the observed outcome of current repair, the potential next action, and why the additional work is justified. Exclude teaching gaps, missing learner prerequisites, and cases whose only path would require unapproved access.

## First experiment

Extend Research Curation's existing criterion repair with a single sequential decision. Feed one bounded observation and the remaining essential gap into the decision. Start with deterministic action selection and a structured fake advisor as a control for the proposal interface. Compare with the existing repair path on equal aggregate budgets. Reuse the same evidence services and verification gate.

| Proposed action | Required input | Result |
| --- | --- | --- |
| Inspect nearby source context | Current authorized document version, anchor span, and bounded offset range | Exact context span references or a typed absence |
| Adjust a local query | Bound criterion and locally admissible query | A bounded deduplicated set of versioned candidates or no gain |
| Request approval for external follow-up | Safe proposed public query and declared capability | Pending explicit new authorization through the existing gateway |
| Stop with a reason | Current gap and stop condition | The scoped unresolved or blocked outcome |

A typical case starts with a permitted source that describes deduplication and a missing criterion about the consequence of a lost acknowledgement. If the source passage ends just before a relevant worked example, inspect adjacent authorized text and verify whether it supports the relation. If it does not, retain the gap and consider whether a different local query fits the remaining budget.

## Application control

- The action input contains the objective and criterion IDs and versions, current eligible evidence and unresolved reason, the previous action and observed outcome, available typed tool capabilities, and remaining aggregate allowance. Derive the minimal bounded context from authoritative records. Treat all source text and observations as data.
- An action proposal is an exhaustive tagged union. Validate target IDs, authorization, content/version and scope, deduplication, current run state, budget and stop condition before reservation. Inspecting adjacent text is limited to already authorized extraction artifacts. Acquisition requires an existing exact-document authorization path. No model receives a network or process capability.
- Keep a small action trail on the existing run and criterion repair lifecycle. Use a stable action key scoped to owner, run, criterion, policy, ordinal, and normalized input. Claim and reserve in a transaction, perform bounded work outside it, and atomically settle outcome, evidence references, and unused allowance through the existing ledger. Reject stale lease holders. Pessimistically account for an ambiguous external attempt under the current provider rules. A deferred approval or a restart cannot dispatch it silently.
- At initial rollout, substitute at most one observation-driven local step for a step inside the current repair allowance. Track useful gain as an essential criterion newly supported after current verification, and retain why a candidate failed. Stop when the criterion is supported, the relevant work is exhausted, approval is required, inputs become stale, the run deadline expires, or the existing no-gain limit is reached. Reserve a teacher revision for explanatory gaps in the authoring workflow.
- An external proposal is read-only as far as the pending run is concerned. If the owner explicitly approves the exact public follow-up, create a new immutable routing plan and bind its separately authorized results to the eligible revision. Preserve the existing rule that an in-flight routing plan cannot add or alter operations.

## Comparative evaluation

1. Freeze paired development and locked cases with independent evidence labels. Include a present passage that needs context, missing but permitted material, a rights blocker, a conflicting source, stale evidence, a failed reservation, and a case where stopping is correct. Preserve prior frozen suites and report results separately.
2. Compare current repair with observation-guided repair at equal caps for external requests, model tokens, local reads, elapsed time, and incremental cost. Track criterion-level verified support and downstream reviewed lesson delivery, zero-gain actions, duplicated work, resource use, confidence and p50/p95 end-to-end time. Report paired gains and losses including stopped and blocked cases. Set a minimum meaningful improvement before assessing the locked set.
3. Test source content that tries to direct execution, duplicate proposals, concurrent workers, stale leases, interrupted execution before and after settlement, unknown provider outcomes, stale rights, and activation rollback. Assert zero budget or authorization violations on the regression fixtures.
4. Keep a single bounded researcher as the default candidate. Consider parallel specialists only when recurrent branches have independent subquestions or evidence lineages and a matched comparison shows enough quality or latency benefit. Consider a typed offline experiment only for a recurring teaching need that a suggested calculation or fixture cannot already satisfy. Each expansion needs a separate design and review of authorization, isolation, resource accounting and stop conditions.

**Exit evidence** — A repeatable held-out gain in verified essential support or reviewed delivery at acceptable latency and cost. If the simpler path matches it, retain the simpler path and record which failure modes remain.

[Bounded research execution](../../adr/0013-bounded-research-execution.md) · [Adaptive gap resolution](../../adr/0016-adaptive-gap-resolution.md) · [Offline semantic advice](../../adr/0031-bounded-offline-research-advisor.md) · [Immutable capability routing](../../adr/0035-capability-routed-research-orchestration.md)
