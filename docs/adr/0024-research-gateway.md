# ADR 0024: Bounded Research Gateway and discovery-only references

**Status:** Accepted

**Date:** 2027-01-01

Layer 2 owns new external acquisition. Explicit owner opt-in invokes a typed capability registry and gateway Effect service. Adapters use the existing shared HTTP boundary and existing scholarly connectors; no provider logic in the use case. The database records a reserved attempt atomically under a provider lock before external calls, with daily/monthly ceilings and spacing. No refunds on uncertain failures, no automatic retry. Other providers proceed independently on ordinary provider failures. Tool execution records contain counts and document IDs, not raw queries, credentials or provider response bodies. A reserved record left by a process crash denotes unknown completion and consumes allowance until the window expires.

External provider capability is disabled unless permitted and configured. Paid-overage risk must be blocked at the provider account, not merely estimated from Baymax's local ceiling. Brave standard terms do not support persistent AI research results/evaluation; do not enable absent explicitly sufficient rights. Exa and SearXNG require operator authorization for retained metadata and free-only service. No search is sent as part of scheduled jobs by this change.

Use private versioned corpus references with explicit gateway-provider source identity. Web metadata and Crossref search metadata are discovery-only, never evidence passages. A sparse discovery result must not overwrite a richer document version or become a new evidence provenance for one. Only source-supplied abstracts from currently approved scholarly connectors may contribute to source-reported claims; full-text acquisition, rights policy expansion and provider-specific semantic evaluation remain later phases.

See [Phase 1 design](../designs/research-gateway-phase-1.md) for the roadmap, current provider terms and acceptance criteria.
