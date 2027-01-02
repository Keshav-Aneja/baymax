# Research Toolkit Phase 2: Scholarly knowledge and evidence access

Candidate design; see [ADR 0032](../adr/0032-scholarly-metadata-and-publication-warnings.md) and [Research Gateway](research-gateway-phase-1.md).

## Flow

```mermaid
flowchart LR
  O[Owner request] --> V[Contract validators and consent]
  V --> L[Shared atomic quota ledger]
  L --> P[Scholarly provider adapters]
  P --> H[Shared HTTP boundary]
  H --> P
  P --> M[Validated metadata and mappings]
  M --> T[Scoped PostgreSQL transaction]
  T --> C[Discovery-only paper leads and DOI aliases]
  T --> G[Owner-scoped citation observations]
  T --> W[Positive publication warnings]
  T --> A[OA candidate locations]
  W --> D[Discovery and current-version eligibility]
  D --> R[Research freshness and lesson handoff]
```

## Owner-facing interface

All endpoints below are relative to `/api/v1/knowledge/scholarly`. `GET /capabilities` reports explicit provider enablement and caps. `GET /observations?limit=20` is an owner-scoped immutable history. `POST /execute` requires owner token and `consent: true`. Example request bodies:

| Operation | Additional fields | Output |
| --- | --- | --- |
| discover | query, limit (1–10) | OpenAlex papers; authors, DOI/OA identity, reference/related work IDs |
| resolve | provider, identity (doi and/or openAlexId; Crossref DOI only) | Canonical metadata, version links and positive warnings where reported |
| citations | doi, direction, maxDepth (1–3), maxNodes (2–25), maxCalls (1–6) | Bounded DOI graph, chronological provider observations, truncation |
| access | doi | Unpaywall OA status and candidate links/versions/licenses (not fetch rights) |
| status | doi | Positive Crossref publisher/Retraction Watch signals; provider-reported coverage only |

The ordinary `/research-gateway/search` also supports OpenAlex when enabled, with the same provider quota. Each execution records reserved/succeeded/failed/deferred, reason, count, document IDs, and timestamps. Canonical DOI/identifier aliases and metadata must not overwrite a richer source or provide evidence provenance. A citation/related-work link identifies a lead and does not establish claim truth. Call resolve separately on selected IDs to obtain metadata without needing query keyword overlap. No automatic traversal in scheduled production discovery is enabled.

## Configuration (all new providers disabled by default)

For each prefix below set `_AUTHORIZED=true` only after verifying permitted data/retention, provider entitlement, and no paid overage; set positive `_DAILY_LIMIT` and `_MONTHLY_LIMIT` (hard local maxima 30/day and 300/month; UTC window, minimum interval 1000 ms). Existing Crossref searches share the same atomic ledger and can consume capacity before status operations.

| Prefix | Optional/required extra |
| --- | --- |
| BAYMAX_OPENALEX | BAYMAX_OPENALEX_API_KEY (optional only if keyless access explicitly allowed) |
| BAYMAX_OPENCITATIONS | BAYMAX_OPENCITATIONS_TOKEN (if obtained) |
| BAYMAX_UNPAYWALL | BAYMAX_UNPAYWALL_CONTACT_EMAIL (required; deliberately chosen operator contact) |
| BAYMAX_SCHOLARLY_CROSSREF | none |

Do not commit credentials, run provider calls on a real topic without consent, or activate the provider configuration in production on the basis of fixture tests. Quotas are upper bounds, not guarantees of a provider's free plan.

## Persistence and provenance

Migration 18 adds immutable scholarly observations, owner-scoped OpenAlex/DOI aliases and citation edges, and positive public publication warnings. Unauthorized/disabled calls do not create observations. An access location is never followed by this phase. Existing research packages are historical snapshots; current-version checks withhold on known adverse publication signals. The absence of a signal has no affirmative safety meaning. Coverage for corrections and retractions is incomplete. 
