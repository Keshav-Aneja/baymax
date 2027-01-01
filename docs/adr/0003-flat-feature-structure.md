# ADR 0003: Flat feature folders with explicit roles

**Status:** Accepted

**Date:** 2027-01-01

## Context
The preference engine's small feature modules were organized into separate `application/` and `domain/` directories. Several contained only one or two files, introducing avoidable navigation depth.

## Decision
Keep smaller feature folders flat. Use explicit role suffixes rather than an extra physical layer for every feature:
```text
modules/preferences/
  preferences.policy.ts
  preferences.service.ts
  preference-events.handler.ts
  review-preferences.handler.ts
```
Use `*.policy.ts` for pure business rules, `*.service.ts` for Effect services, `*.handler.ts` for use cases/event handlers, and meaningful suffixes for schedulers, resolvers, builders, validators and mappers. Keep shared helpers, consumer-owned ports and composition at appropriately scoped package boundaries. Add nested folders only when real cohesion or size justifies them.

## Alternatives
Repeating application/domain folder trees in every feature is overly rigid for tiny modules. A single undifferentiated directory for all features loses ownership.

## Consequences
The logical three-layer architecture remains in force despite flatter physical paths. Policy and pure validator/mapper modules may not import application services, persistence, transport or provider clients. Architecture checks must enforce the role boundaries rather than rely on directory names alone.
