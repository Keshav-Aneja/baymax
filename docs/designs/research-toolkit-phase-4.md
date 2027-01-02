# Phase 4 — Engineering and emerging knowledge intelligence

See [ADR 0034](../adr/0034-engineering-signals-and-source-lineage.md).

```mermaid
flowchart LR
  O[Owner request and explicit public query] --> L[Atomic provider ledger]
  L --> P[GitHub / HN / Bluesky / Context7 / RSS]
  P --> M[Validated metadata and normalized source links]
  M --> S[Owner-scoped immutable signal observations]
  S --> G[Original project and resource lineage]
  G --> D[Discovery-only corpus leads]
  D --> A[Phase 3 authorized text acquisition]
  A --> K[Qualified opportunity with separate discovery origins]
```

## Endpoints

Relative to /api/v1/knowledge/emerging, GET /capabilities returns provider quotas; owner-only GET /observations?limit=20 returns immutable observations; GET /clusters returns bounded owner-specific project/resource clusters. POST /execute requires owner token and consent:true.

| kind | Parameters | Capability |
|---|---|---|
| github | query, limit (1–10) | Public repository search, no private credentials |
| github-project | project owner/name | Resolve exact project metadata |
| github-release | project owner/name | Public latest non-draft stable release metadata and version/tag link |
| hackernews | feed top/new/show, limit (1–5), optional filter | One list lookup then individually reserved item requests; title filter is local |
| bluesky | query, limit (1–10) | Public post IDs, public author and validated external primary links; no post bodies |
| context7 | query, optional library/version, limit (1–10) | Official source links and requested/served version status; snippets/rules are not persisted |
| rss | exact public HTTPS url, limit (1–10) | Approved one-time feed discovery through existing DNS-pinned connector, metadata only |

## Provider authorization

For each prefix, set _AUTHORIZED=true only after confirming permitted source/data use, account quota and zero paid overage; _DAILY_LIMIT and _MONTHLY_LIMIT must be positive, capped at 30/300 with minimum 1000 ms between reservations. All disabled by default.

- BAYMAX_GITHUB_DISCOVERY (public unauthenticated REST)
- BAYMAX_HACKERNEWS (public official Firebase API)
- BAYMAX_BLUESKY (cached public AppView)
- BAYMAX_CONTEXT7 (requires explicit BAYMAX_CONTEXT7_KEY from an authorized free teamspace; never use private libraries/credentials)
- BAYMAX_RSS_DISCOVERY (exact public feed explicitly supplied by owner)

No live provider traffic in tests. Do not connect accounts, create tokens, charge overages, fetch restricted content or activate background feeds on the basis of fixture results.

## Storage and evidence

Migration 20 maintains immutable observations and owner-scoped latest signals. A GitHub repo permalink with casing, trailing slash and tracking variation normalizes to one canonical project resource. A distinct documentation or release page remains separate. Signals from GitHub, HN, Bluesky and RSS may identify the same original resource; the corpus still has one private discovery-only lead and never treats those reposts as evidence. Project-cluster authors, recency and unique-resource novelty are public metadata scoped to the owner, not quality votes. Trend uses observed distinct resource first-seen counts for two bounded seven-day windows (insufficient history otherwise).

Qualified opportunity candidates carry optional discoveryOrigins separately from evidence sourceIds. Metadata-only emerging leads cannot qualify as evidence. Once an authorized Phase 3 source is acquired, the opportunity records upstream discovery providers without increasing independent evidence provenance. The current shared search gateway remains compatible; capability-driven automatic orchestration is the next phase.

## Evaluation

Test the five providers against fixed synthetic responses, authorization/quota enforcement including HN fan-out, canonical project grouping, hostile response size, source-only evidence exclusion, and actual Phase 3 acquisition followed by a qualified opportunity. Matched three-topic engineering discovery fixture compares three repeated search calls against one repository search, one discussion lookup and one documentation lookup; both have three calls. Record distinct resources rather than count reposts. Re-run frozen deterministic and paired full-text benchmarks without enabling external calls.
