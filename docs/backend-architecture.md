# Backend architecture: Effect migration

Baymax keeps its Fastify HTTP contract (v7), PostgreSQL and pgvector storage and React frontend. Effect v3 is used for application workflows and resource ownership, not as a new wrapper around the former all-in-one store.

See the authoritative [architecture decision records](adr/README.md) before changing these boundaries.

## Layers

- **Presentation** (`apps/backend/src/modules/user-preference-engine`): feature routes, request parsing, token authority, HTTP error mapping. No raw SQL. Bootstrap parses environment variables and creates the runtime; provider HTTP adapter stays out of the domain.
- **Application and domain** (`packages/user-preference-engine`): five Effect services (`Topics`, `Profiles`, `Events`, `Assessments`, `Preferences`) composed with layers. Event dispatch is exhaustive. Feature-specific handlers apply rules; analytical policies are deterministic TypeScript. Effect's clock supplies one timestamp per operation. The scheduler is an interruptible Effect fiber. `DomainError` and `PersistenceError` have typed failure channels; transport decides status codes.
- **Infrastructure** (`packages/persistence/src/modules/user-preference-engine`): PostgreSQL schema, row codecs, repository implementation and scoped connection pool. Connection-bound transaction callbacks atomically commit event consequences or roll back. No provider calls inside a transaction.
- **Contracts** (`packages/contracts/src/user-preference-engine`): Zod schema-first, frontend-safe domain/API shapes. Keep existing JSON and HTTP semantics; no duplicate schema systems.

Request flow: route parses input → runtime runs feature Effect → use case executes pure policy and repository methods → typed result/error → route response. The repository port is owned by the core. Its asynchronous unit-of-work receives a connection-bound repository, with bounded transactions and explicit rollback.

## Feature boundaries

The user preference engine is one independently scoped workspace package, not the global backend. Future engines receive their own packages and composition roots rather than adding unrelated services here.

- `packages/user-preference-engine/src/modules/` owns preferences, behaviour, knowledge, temporal context, exploration, consolidation, events, profiles and topics. Each small module keeps its files together, naming domain rules `*.policy.ts` and application orchestration `*.service.ts`, `*.handler.ts`, `*.scheduler.ts`, `*.builder.ts` or `*.resolver.ts`. The boundary checker prevents policy files from depending on application or persistence; add nested directories only when volume warrants them. Shared helpers and repository ports sit outside feature folders.
- `apps/backend/src/modules/user-preference-engine/` owns HTTP routes, local authentication helpers and model provider adapter. The backend bootstrap remains the composition root.
- `packages/contracts/src/user-preference-engine/` is the browser-safe engine contract; import `@baymax/contracts/user-preference-engine` or the relevant explicit feature subpath.
- `packages/persistence/src/modules/user-preference-engine/` is the PostgreSQL adapter and schema. It implements the engine's ports and is exported under `@baymax/persistence/user-preference-engine`.
- `apps/frontend/src/modules/user-preference-engine/` owns the page, components and styles. The frontend root only mounts the feature page.

## Outbound services and boundary data

The shared `packages/clients` workspace provides an Effect HTTP service and the reusable structured `AgentClient`. The preference adapter only supplies its feature prompt and schema. A configured provider is optional. HTTP, agent, bootstrap, PostgreSQL and frontend API code each own their boundary validators and mappers; canonical Zod schemas remain in contracts. The core is independent of these network adapters. See ADR 0006 and ADR 0007.

## Engineering sources

The implementation applies the approved backend standards, ECC [TypeScript Patterns](https://github.com/affaan-m/ECC/tree/7764fe5576f6f9bafc03b2d89421a3c3fa4cf9a3/skills/typescript-patterns), and pstack [TypeScript Best Practices](https://github.com/backnotprop/pstack/tree/b5c32a3cc6cf2cefbaf1e5c35b933d614635ad5f/skills/typescript-best-practices), including type-system and boundary discipline. The sources are pinned reference material, not executable hooks.

## Verification

Tests live outside production source under the root `tests/` directory. Unit tests run deterministic policy and interpreter logic; integration tests exercise real PostgreSQL and pgvector, Effect layers, and the HTTP API, plus a mocked external model adapter. Browser journeys exercise the built UI/API. See [tests/README.md](../tests/README.md). The backend Turbo test task includes the root unit, integration, and support inputs, so moving tests outside the workspace cannot cause stale cached results.


`npm run check` checks formatting, typed production backend/contracts lint, package boundaries and runtime import cycles, strict typechecking, tests and builds. `npm run smoke` boots the bundled backend, validates the daily job, clean shutdown and same-day restart. `npm run test:e2e` runs Chromium desktop and phone viewport journeys against built frontend and backend. TestClock checks deterministic time without sleeps; a real corrupt-record test checks that persistence failures remain server errors.

The public API and logical schema remain compatible; a new additive evidence index limits historical interaction reads to the relevant window. Assessment learning still reads a user's assessment history to preserve recall semantics. Incremental projections, production auth, and physically measured throughput are follow-up engineering projects, not claims of this migration. Existing frontend typography and layout are unchanged.

Production backend code is linted with strict TypeScript rules; historical integration tests are typechecked and run but are not covered by typed production lint. No model provider is contacted during test runs.

## Reviewed learning sessions (candidate)
`packages/learning-session-engine` owns material review and session orchestration as separate services. Interfaces in `ports/` connect through backend adapters, not other core implementations. Contracts, persistence, backend HTTP, frontend and tests have matching `learning-sessions/` modules. The composition root is responsible for the research handoff and learner evidence adapters. See ADR 0029. Legacy remains the default.
