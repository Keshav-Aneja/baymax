# Baymax engineering rules

Read `docs/backend-architecture.md` before modifying backend code.

- Keep the modular monolith and dependency direction: HTTP transport → application services/domain → consumer-owned repository ports; persistence implements ports. Only the composition root wires adapters. Keep client-safe contracts separate.
- Keep the preference engine grouped in `packages/user-preference-engine/src/modules/<feature>/`. Keep related routes, contracts, SQLite adapters and UI in the corresponding user-preference-engine module of their own layer. Do not add unrelated engines there. Keep small feature directories flat, using meaningful role suffixes (`*.policy.ts`, `*.service.ts`, `*.handler.ts`, etc.); separate application and domain directories only when their size merits it.
- Keep tests exclusively under root `tests/{unit,integration,e2e}/<engine>/`; shared fixtures belong in `tests/support/<engine>/`. Include root test inputs in the Turbo test cache key; do not import tests from production.
- Use Effect for asynchronous workflows, typed failures, dependency injection, time and scoped resource lifecycle. Keep pure calculations ordinary TypeScript. Synchronous SQLite transactions must not suspend; snapshot, evidence and deduplication remain atomic.
- Model variants with discriminated unions; handle every variant exhaustively. Infer types from authoritative schemas. Parse external JSON, config, HTTP and stored rows at their boundaries. No unsafe casts, non-null assertions, `any`, or disabled strict checks in production code.
- Name abstractions for real concepts. Split by responsibility, not phase number or arbitrary line counts. Use explicit public package exports; do not deep-import implementation files. Avoid generic managers and universal CRUD repositories.
- Prefer small, readable functions, clear names, early returns, immutable updates where practical, explicit dependencies, and comments explaining invariants. Measure hot paths before optimization. Never hide exceptions or log secrets.
- Preserve API contracts and database compatibility unless a migration is explicitly designed. Add regression tests for changed behavior, authorization, duplicate/retry handling and rollback.
- Before handing off changes: `npm run check`, `npm run smoke`, `npm run test:e2e`. Fix failures rather than weakening gates.
