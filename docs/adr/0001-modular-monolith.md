# ADR 0001: Modular monolith and feature ownership

**Status:** Accepted

**Date:** 2027-01-01

## Context
Baymax will have multiple intelligence, curation, discovery and ranking engines. The initial user preference code mixed HTTP, persistence, event handling and business rules, making it difficult for agents to reason about ownership.

## Decision
- Use a modular monolith in the existing Turborepo. The user preference engine is a dedicated `packages/user-preference-engine` workspace, with feature modules. Future unrelated engines get their own appropriately scoped packages.
- Three logical layers: presentation (request handling), application/domain (use cases and pure policy), and infrastructure (persistence/provider adapters).
- Engine-owned ports define required capabilities; adapters implement them. Only the composition root selects concrete adapters.
- Server routes, frontend modules, contracts and persistence have matching engine-scoped directories. Browser code consumes only browser-safe contract exports. Maintain explicit package dependencies and public exports; prohibit cross-package relative imports and cycles.

## Alternatives
A single large store/controller is simpler initially but produces tightly coupled changes. Microservices per phase add network, transactions and deployment overhead without an independent scaling requirement. A package per small feature also fragments cohesion unnecessarily.

## Consequences
Feature changes have clear ownership. Cross-layer coordination is explicit and checked by `npm run lint:boundaries`. Physical packages need not correspond one-to-one with conceptual layers. Maintain the existing external API and database unless a migration is approved.
