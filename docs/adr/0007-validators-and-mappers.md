# ADR 0007: Dedicated validators and pure mappers

**Status:** Accepted

**Date:** 2027-01-01

## Context
Transport routes defined ad hoc Zod schemas, provider calls parsed responses inline, and SQLite row codecs combined validation and transformation logic. As features grow, scattered validation and conversion make changes harder to review.

## Decision
- Put boundary schemas and validation functions in scoped `*.validators.ts` files, deriving types from existing shared contracts rather than duplicating schema shapes. Route handlers and services invoke named validators at their boundaries.
- Put nontrivial wire/domain, database/domain, provider protocol and configuration transformations in scoped `*.mappers.ts` files. Mappers accept validated typed inputs. Row codecs can compose separate validator schemas and pure row mappers.
- Validate at boundaries: HTTP request body/query/params, auth/configuration, persisted rows and serialized JSON, external provider response envelopes and structured responses, and browser API responses. Treat untrusted data as unknown until validated.
- Keep business invariants and decisions in domain policies or application handlers, not in generic boundary validators. Do not revalidate trusted internal values merely to add a validator. Trivial object literals used solely for local calculations are not boundary mappers.
- Preserve error classification: malformed requests are 400; invalid model output is the existing interpret failure; corrupt persisted data is a server-side error. Do not expose private payloads in errors.

## Alternatives
Inline schema declarations spread boundary contracts across workflows. A single global validators/mappers utility becomes another god module; a second set of DTO schemas can drift.

## Consequences
Interfaces are easier to inspect and test, validation stays at the relevant boundary, and data transformation is reusable. Contract definitions remain the single source of schema truth. Do not move business rules into validators or introduce needless wrappers for already validated internal data.
