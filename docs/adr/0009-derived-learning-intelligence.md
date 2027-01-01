# ADR 0009: Derived learning objectives and evidence

**Status:** Accepted

## Decision

Layer 2 reads Layer 1 through a typed read-only port composed from the same Effect runtime. Plans retain the learner profile version, evidence IDs and only explicit owner-confirmed prerequisite edges. Effective exclusions and temporary learning budgets constrain planning; no generated objective mutates preferences or establishes mastery. Persist per-user derived records and make identical planning inputs idempotent. No external AI model is required; use the shared AgentClient only for explicitly enabled, schema-validated assistance, never as an authority for exclusions, budgets or verified prerequisites.

## Consequences

Research and curation can consume stable opportunity and intent IDs while the planner adapts to newer profiles. Topic hierarchy does not imply a verified learning prerequisite. Quality observations are not claims of expertise or historical accuracy.
