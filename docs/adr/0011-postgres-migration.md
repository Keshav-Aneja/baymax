# ADR 0011: PostgreSQL and pgvector migration

**Status:** Accepted

**Date:** 2027-01-01

## Context

Layer 3 needs relational provenance, durable research checkpoints and semantic
retrieval. Layer 1 and 2 currently depend on synchronous SQLite repositories.
The owner explicitly approved migrating to PostgreSQL with pgvector before
Layer 3.

## Decision

Use PostgreSQL 17 with pgvector. Retain feature-owned ports, immutable source
and profile versions, authorization predicates and the existing HTTP contracts.
Convert persistence ports to asynchronous operations. Pass a connection-bound
repository to transactional callbacks; never simulate synchronous PostgreSQL
with a blocking worker or hold transactions open across model/provider calls.
Preserve rollback, deduplication, version ordering and scope restrictions.

Use versioned, transactional SQL migrations and a single bounded connection
pool. Store structured snapshots in JSONB and index textual retrieval with
PostgreSQL full-text search. Store embeddings by document version and model,
including dimension validation. Only currently visible document versions may
be returned by retrieval. Do not fabricate embeddings when no provider is
configured. Exact cosine search is the initial baseline; approximate indexes
require extra evaluation and fixed model dimensions.

The runtime uses PostgreSQL exclusively. An explicit offline importer copies the existing Layer 2 SQLite snapshot into an empty target transactionally; it never deletes or changes the source. The SQLite-specific clauses in ADR 0002 and ADR 0008 are superseded; the Effect and corpus ownership decisions remain accepted. Coarse transaction advisory locks initially preserve former SQLite serialization semantics across processes; finer concurrency requires measured contention and separate verification.

## Alternatives

Keeping SQLite would defer the cost but complicate implementing concurrent
research and versioned vector retrieval. An untested all-at-once adapter
replacement risks data loss and HTTP regressions.

## Consequences

Docker Compose supports a local database and CI must exercise real pgvector.
No active external database or model provider is required or contacted without
configuration. Actual user data migration remains an explicit local operator action; CI uses disposable databases and a legacy fixture.
