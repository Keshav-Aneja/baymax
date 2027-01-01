# ADR 0008: Knowledge corpus and secure source acquisition
**Status:** Accepted; SQLite storage clause superseded by ADR 0011

**Date:** 2027-01-01

## Context
Layer 2 collects external information independently of the learner profile. Public source metadata can be reused across learners; private and restricted imports must remain isolated. The current backend uses SQLite and has a shared outbound client.

## Decision
The Knowledge Opportunity Engine is a separate modular workspace. Use normalized source, subscription, acquisition-run, document and immutable version tables in the existing SQLite adapter until an explicit PostgreSQL/pgvector migration is approved. Public scope is globally reusable; private and restricted metadata are partitioned by user. Registration creates an authorized subscription. Only owners may trigger writes via HTTP. Keep the learner profile authoritative in Layer 1.

Public acquisition uses approved RSS/Atom feeds, arXiv and Crossref metadata endpoints, and manual imports (including X links). No X timeline scraping, paywall bypass or automatic restricted-content retrieval. Provider calls use shared Effect clients; public HTTPS retrieval resolves and pins public IP addresses, refuses redirects, caps download sizes and deadlines, and treats XML/remote content as untrusted. No network I/O inside transactions. Store metadata and source-provided summaries, not unrestricted full-text scraping.

## Consequences
Source failures are auditable, deduplication and revisions are atomic, and the same normalized documents can feed later discovery. SQLite is a local development foundation, not a claim of distributed production readiness.
