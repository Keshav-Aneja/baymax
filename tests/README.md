# Baymax tests

All tests live here, separated from production source. Add a new engine's directory under the relevant test category.

```text
tests/
  unit/user-preference-engine/         # Pure policies and rule interpreter
  integration/user-preference-engine/  # Effect services, PostgreSQL + pgvector, Fastify, adapter contracts
  e2e/user-preference-engine/          # Playwright: built browser + API + database
  support/user-preference-engine/      # Shared fixtures and test harness
  tsconfig.json                        # Strict test typecheck
```

- `npm run test:unit`: fast, deterministic unit tests; no real I/O.
- `npm run test:integration`: real local persistence, service runtime, HTTP authorization and migration tests; external provider only is mocked.
- `npm test`: Turbo runs unit and integration tests. Its backend task includes root test files and fixtures in its declared inputs.
- `npm run typecheck:tests`: checks all test TypeScript, including browser journeys.
- `npm run test:e2e`: builds both apps and runs desktop and mobile Chromium viewport tests. Install browser dependencies first with `npx playwright install --with-deps chromium`.
- `npm run smoke`: bundled backend startup, daily job, clean shutdown and durable restart.

Keep each test named after its behavior and feature; fixture data must be synthetic. Run all checks before publishing.

Integration, smoke and browser tests require a disposable PostgreSQL URL in BAYMAX_TEST_DATABASE_URL. Each test suite creates and removes isolated schemas; never use a production database.

## Research evaluation

Run `npm run eval:research` against the disposable PostgreSQL test database to record a versioned deterministic research benchmark. See the [Phase 0 evaluation guide](../docs/evaluations/README.md). Its quality observations do not replace the unit, integration and browser correctness gates.
