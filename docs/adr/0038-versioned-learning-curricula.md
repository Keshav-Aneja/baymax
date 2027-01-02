# ADR 0038 — Versioned curricula above session planning

- **Status** — Proposed for the local curriculum candidate.
- **Date** — 2027-01-02

## Context

Baymax's current learning plan makes a bounded session promise. Broad goals require weekly milestones, dependencies, and a way to revise future work while preserving what previous sessions promised.

## Proposed decision

Knowledge Opportunity owns a versioned owner-scoped curriculum above the existing learning planner. Separate the durable milestone graph from the expanded near-term schedule. A confirmed study day maps to an immutable objective snapshot. Preserve the original goal and defer scope explicitly. Plan before dispatching any research. Validate model or reviewed human proposals with application-owned rules for prerequisites, budget, identity, and scope.

## Alternatives

Expanding the existing session budget into a multi-week plan conflates a whole curriculum with a deliverable session. Keeping a prose roadmap alone makes dependencies and revision history difficult to validate.

## Consequences

Propose additive private storage and candidate APIs. Rollback disables new curriculum operations and retains authored revisions and exact session bindings. The decision builds on ADR 0026. Candidate operation and any live model use require separate authorization.

[Implementation design](../designs/learning-curriculum/01-curriculum-planning.md)
