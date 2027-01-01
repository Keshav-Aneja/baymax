# ADR 0002: Effect runtime and transaction boundaries

**Status:** Accepted for Effect runtime; synchronous SQLite decision superseded by ADR 0011

**Date:** 2027-01-01

## Context
The original backend mixed storage, workflows, scheduling, authorization and error handling. We need explicit dependencies, errors, lifecycles and deterministic tests while preserving existing SQLite data and HTTP behavior.

## Decision
- Use Effect v3 Context services, Layers, ManagedRuntime, typed tagged failures, Clock and scoped resources for application orchestration. Execute effects at runtime boundaries, not inside another service. Pure business policies remain ordinary TypeScript.
- Validate serialized values at transport and storage boundaries; retain Zod shared contracts. Map expected domain failures to HTTP status at the HTTP edge.
- Keep synchronous Node SQLite and a single scoped connection. Keep its unit-of-work callback synchronous; atomically commit event deduplication, evidence and new profile versions or roll back. Never perform network I/O while that transaction is open.
- Use Effect's clock and scheduler for time-dependent jobs; interrupt fibers and dispose resources at shutdown.

## Alternatives
A thin Effect wrapper around the legacy store would leave the same coupling. Changing database/framework and rewriting the whole engine at once would risk compatibility. Making every pure calculation an effect adds unnecessary complexity.

## Consequences
Use dependency injection and tested layers, explicit typed failure channels and deterministic clocks. The executable backend build and smoke test must verify startup, scheduling, shutdown and durable restart. Database access stays synchronous until performance evidence and an approved ADR justify a different adapter.
