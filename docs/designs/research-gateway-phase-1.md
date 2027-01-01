# Research enhancement: Phase 1 — Research Gateway

## Contract and boundaries

One owner-authorized external search request, with explicit provider list and bounded result count, becomes independent gateway executions. Registry entries declare provider, capability, limits and availability. The gateway is an Effect application service in the knowledge opportunity engine: it cannot call network or SQL. Its ports are implemented by typed clients and the PostgreSQL adapter. Search execution is independent of the existing scheduler and automatic personalization; no new implicit outbound query.

```
Owner POST /api/v1/knowledge/research-gateway/search
  -> validated consent + exact search query
  -> capability registry / quota reservation (PostgreSQL)
  -> provider adapter (shared HTTP boundary, no retry)
  -> normalized private document references
  -> existing versioned corpus / source provenance
  -> terminal execution record (success, partial, deferred, failed)
  -> existing Layer 2 discovery and Layer 3 retrieval
```

## Work packages

1. Contract, typed registry and durable atomic daily/monthly reservations. Each attempt is charged to the local allowance before dispatch; interruption never refunds an ambiguous request. A provider outage or exhaustion cannot stop another provider. No raw query or provider body in execution telemetry. A stale reserved attempt is an explicitly unknown result, not an automatic retry.
2. Integrate existing Crossref and arXiv metadata connectors and optional Brave, Exa and approved SearXNG adapters. Keep web providers off by default. Only server configuration may enable approved providers. Exact owner-supplied query is sent; no profile, auth token, learned preferences or arbitrary URL to the provider. Preserve no external caller-supplied endpoint or credentials.
3. Ingest only permitted metadata into the existing corpus, per learner, with provider source identity and canonical URL. Web result snippets and titles are not evidence; mark the documents discovery-only. Metadata-only refresh must not overwrite an existing evidence-bearing version. arXiv may carry the source-provided abstract under the existing corpus policy. Crossref title-only gateway results are discovery-only. Full text acquisition is Phase 3.
4. Validate in deterministic tests: no consent/no enabled provider/no quota -> no outbound calls, malformed responses, duplicate canonical URL, provider failure isolation, concurrency against real PostgreSQL, restart retains spending, query privacy, authorization, source versions, and no claims from discovery-only metadata. Re-run prior checks and compare coverage on frozen pilot separately from actual external acquisition. No free-account credentials needed for fixtures; real provider quality remains unverified until approved configuration is available.

## Rights and free-resource policy (2027-01-01)

- [Brave search terms](https://api-dashboard.search.brave.com/terms-of-service) restrict retention and AI evaluation on standard terms. [Pricing](https://api-dashboard.search.brave.com/documentation/pricing) provides monthly credits but does not guarantee zero charges. Enable only where the account's terms explicitly permit Baymax retrieval and storage (and evaluation if performed), credit spending cannot exceed free grants, and auto reload/postpaid top-ups are disabled.
- [Exa billing](https://exa.ai/docs/admin/billing) describes free monthly credits and optional automatic purchases. Use a dedicated free-only team with no payment method/recharge and operator-reviewed metadata rights. Limit to one simple Search request (no extra contents or agents). No automatic fallback to billing-dependent operations.
- [SearXNG API](https://docs.searxng.org/dev/search_api.html) requires JSON-enabled instance; use only an operator-controlled/approved instance with an approved upstream engine set and retained-metadata rights. Do not scrape or abuse public instances.
- Local counters are conservative ceilings, not provider balance introspection. Paid provider use remains disabled unless the operator explicitly attests provider-side no-paid-overage protection and retention rights. No credentials or private benchmark queries in the public repo.

Phase 1 is not a new web crawler, new agent framework, semantic source judge or automatic paid service. Later phases handle scholarly graph expansion, source-page extraction, agent routing and evidence intelligence.

For an explicitly requested personalized Layer 2 discovery run, supply `externalProviders` alongside a positive `maxExternalQueries`. When local candidates fail qualification, the gateway receives only canonical, non-blocked topic labels (not private goals, profile context or model-generated advice). Provider executions consume the existing external-query allocation and the normal second local pass sees the ingested references. With no `externalProviders`, the previous explicit Crossref path is preserved for API compatibility. Schedulers still use zero external queries.

Live acquisition is separate from deterministic CI. The manual `Live scholarly gateway smoke` workflow uses only three generic public queries and free Crossref/arXiv endpoints, exports aggregate counts only, and fails on provider errors. `node --import tsx scripts/evaluate-gateway.mts --live` runs the same check against a disposable PostgreSQL database locally. The three-topic private pilot is intentionally not committed or sent through a public workflow.
