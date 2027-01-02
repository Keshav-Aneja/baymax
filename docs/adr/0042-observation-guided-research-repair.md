# ADR 0042 — Observation-guided repair within the existing research lifecycle

- **Status** — Proposed, contingent on an observed residual research problem.
- **Date** — 2027-01-02

## Context

Criterion repair already supports durable bounded follow-ups. A prior observation can show that inspecting source context or changing a local query would be more useful than consuming the next predeclared step.

## Proposed decision

Evaluate one sequential observation-guided local repair action at equal budget. Validate and execute the action within the existing Research Curation state machine and ledger. Keep stopping and sufficiency under application policy. Require a new immutable Research Gateway plan and separate exact approval for any proposed external follow-up. A new provider, live advisor, parallel workers, or executable experiment tool requires a separate decision.

## Alternatives

A general agent runtime offers greater flexibility with additional state, policy, and recovery complexity. Expanding fixed query options remains the control where observation-driven choices do not improve held-out outcomes.

## Consequences

The experiment can test whether adapting one action improves evidence or delivery while keeping authorization and recovery semantics intact. Rollback disables the action selector for new runs and retains prior observations and charges. This proposal builds on ADRs 0016, 0027, 0031, 0035 and 0036.

[Implementation design](../designs/learning-curriculum/05-bounded-research-adaptation.md)
