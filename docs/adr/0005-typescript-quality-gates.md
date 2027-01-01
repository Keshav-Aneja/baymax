# ADR 0005: Strict TypeScript and schema-first boundaries

**Status:** Accepted

**Date:** 2027-01-01

## Context
Passing functional tests alone did not satisfy the desired quality standard. The project adopted the pinned ECC TypeScript Patterns and pstack TypeScript Best Practices references documented in the engineering guide.

## Decision
- Keep strict compiler flags, schema-derived types, discriminated unions and exhaustive dispatch. Treat external data as unknown until validated. Avoid unsafe casts, non-null assertions, untyped any, floating promises and unchecked JSON in production code.
- Prefer simple cohesive abstractions, clear names, readable small functions, and explicit package exports. Extract shared code for real reuse, not speculative complexity.
- Enforce formatting, typed ESLint, package boundaries, cycles, typechecking, executable builds and real tests in CI. Use structured diagnostics that do not expose credentials or sensitive payloads.

## Alternatives
Relying on agent convention alone or lowering lint/type strictness hides defects. Proliferating schema types or generic CRUD managers introduces duplication and weakens useful type guarantees.

## Consequences
Changes that violate the gates must be corrected rather than suppressed. Tests remain the measure of behavior, not a substitute for understandable code. See the [engineering guide](../backend-architecture.md) for the approved references and verification commands.
