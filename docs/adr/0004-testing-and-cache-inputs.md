# ADR 0004: Independent test hierarchy and reliable caching

**Status:** Accepted

**Date:** 2027-01-01

## Context
Tests previously lived beside production modules, with some unit and integration cases mixed together. Moving tests outside workspaces can silently invalidate assumptions in Turborepo cache configuration.

## Decision
- Put tests under root `tests/unit/<engine-or-package>/`, `tests/integration/<engine-or-package>/`, `tests/e2e/<engine>/` and reusable fixtures under `tests/support/<engine-or-package>/`.
- Unit tests test deterministic policy. Integration tests use real local infrastructure, Effect layers and API behavior where practical. Mock external providers; use synthetic data and no live credentials. E2E uses built frontend and backend with a real browser.
- Include root test files, fixtures and configuration in the backend Turbo test inputs. Build tasks depend on upstream builds; verify dependency changes invalidate downstream task keys.
- Run `npm run check`, `npm run smoke` and `npm run test:e2e` before publishing. Do not weaken checks to pass CI.

## Alternatives
Co-location can make tiny projects convenient but was explicitly rejected for Baymax. Counting only workspace-local files for test cache keys can replay stale test results.

## Consequences
Separation supports fast focused suites and actual integration/E2E confidence. The test hierarchy is enforced in the architecture checker and the test source is independently strictly typechecked. Coverage claims describe executed environments, not unverified production behavior.
