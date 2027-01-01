# ADR 0018: Scoped cumulative research memory and freshness

**Status:** Accepted

**Date:** 2027-01-01

## Decision

Persist neutral exact source-attributed passages from qualified packages as reusable research memory. Public entries are derived only from explicitly public corpus documents and omit user IDs, source-account IDs, run IDs, package IDs, preferences and rankings. Private entries are keyed by learner scope. Store deterministic assertion fingerprints and immutable source document versions, and keep historical states when a source changes. Do not deduplicate opposing assertions. PostgreSQL full-text search finds reusable assertions without manufacturing embeddings.

Prioritize at most one eligible remembered document per bounded retrieval. Re-resolve its current version and actual provenance through the Layer 2 discovery service, applying current learner exclusions and verifying original passage offsets before use. Retrieval reservations still apply and evidence is evaluated again. Expired or changed memory is never seeded.

The package freshness check revalidates each recorded passage and learner profile version, records source review deadlines (documentation 30 days, research papers 180, other material 90), and persists a qualified current/needs-review/blocked state. Historical packages are audit snapshots, not a guarantee that their assertions are currently deliverable.

## Alternatives and consequences

A global cache of personalized synthesis could leak private learner context; a mutable last-value store would hide the source version behind a finding. Use scoped records and version dependencies instead. Search maintenance marks expired, superseded or withdrawn records; the final handoff must recheck freshness even if maintenance has not run. No public source material is returned when the current learner is ineligible to access it, and no empirical truth is inferred from reuse.
