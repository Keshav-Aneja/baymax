# Architecture decision records

These records are the authoritative architectural decisions for Baymax. The [engineering guide](../backend-architecture.md) describes how the current implementation applies them.

| ADR | Decision | Status |
| --- | --- | --- |
| [0001](0001-modular-monolith.md) | Modular monolith, feature ownership and dependency direction | Accepted |
| [0002](0002-effect-runtime.md) | Effect services, typed failures, and synchronous SQLite transaction boundaries | Accepted |
| [0003](0003-flat-feature-structure.md) | Flat feature folders with explicit role suffixes | Accepted |
| [0004](0004-testing-and-cache-inputs.md) | Separate test hierarchy and explicit cache inputs | Accepted |
| [0005](0005-typescript-quality-gates.md) | Strict TypeScript, schema-first contracts and quality gates | Accepted |
| [0006](0006-external-services-and-agent-client.md) | External API service and one reusable AI client | Accepted |
| [0007](0007-validators-and-mappers.md) | Dedicated boundary validators and pure mappers | Accepted |
| [0008](0008-knowledge-corpus.md) | Knowledge corpus and secure public source acquisition | Accepted |

## How to use these records

Before changing architecture, read this index and the relevant accepted ADRs. Accepted decisions apply to all human and automated contributors. If a user requests a conflicting change, articulate its tradeoff, obtain their decision, and record the replacement ADR and superseded record before changing the implementation. Do not silently weaken architectural gates. Add a numbered ADR for a new consequential decision; do not use ADRs to document each routine implementation detail or bug fix.

New records should contain Status, Date, Context, Decision, Alternatives and Consequences. Include verification or migration notes where appropriate. Keep accepted records as history; mark a replaced decision Superseded by the new ADR. Link changes in the implementing commit or pull request.
