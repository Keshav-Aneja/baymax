# ADR 0032: Scholarly metadata, bounded citation traversal and publication warnings

Status: Accepted for the candidate, providers disabled by default  
Date: 2027-01-02

## Context

ADR 0024 separates discovery-only metadata from evidence. The Research Toolkit needs canonical paper identity, citation-neighbor discovery, open-access location discovery and publication-integrity signals without widening the set of authorized evidence. Prior benchmark deficits were predominantly missing source text, not ranking.

## Decision

- Extend the shared gateway with OpenAlex metadata search and a typed scholarly operation surface for OpenAlex/Crossref identity, OpenCitations traversal, Unpaywall location discovery and Crossref publication status. Keep protocol adapters in the backend's provider module; strict application schemas and pure mapping; use the existing shared HttpClient and atomic provider quota ledger. No implicit retry, unbounded pagination, PDF retrieval, HTML scraping, semantic inference, automatic account creation or provider contact.
- Require affirmative operator authorization, explicit caps and owner consent for new outbound operations. OpenAlex authorization attests free-only entitlement and no paid overage; account limits remain the operator's responsibility. Unpaywall explicitly requires an operator-designated contact address; never infer one from learner identity. Use credentials only at the fixed provider endpoint.
- Immutable owner-scoped scholarly observations record the provider, execution and observation time. DOI is normalized, aliases are exact, preprints and published versions are explicit relations rather than silently merged. Inconsistent aliases fail closed. Citation traversal is constrained by requested calls, nodes, depth, response bytes and ledger caps.
- Provider metadata becomes private, discovery-only corpus leads. No abstract or provider-supplied text is inserted by these adapters. OA links are candidates, not authorization to download or reuse content. Phase 3 will separately evaluate acquisition and extraction.
- Positive publisher/OpenAlex/Retraction Watch notices durably quarantine affected DOI/identifier evidence. Missing notices mean unknown, not "safe"; no automatic clearing, historical mutation, or inferred retraction of the notice itself. Public positive facts may be shared across owner scopes; observations and graph edges remain owner-scoped. Existing source/version handoff validation must reject quarantined evidence and adjudicate package freshness.
- Do not claim end-user learning gain solely from an increased graph or metadata pool. Re-run the frozen research and learning evaluations, replay archived topics unchanged, and measure synthetic acquisition separately. Real provider and extraction benchmarks require explicit provider configuration and authorization.

## Alternatives

A separate network/agent client would duplicate credentials and undermine quota ownership. Automatic full-text ingestion would collapse the rights boundary. A single title-based identity key conflates versions. Treating an absent retraction record as clearance would misrepresent incomplete provider coverage.

## Consequences

More precise discovery and audit trails are available through opt-in routes. No production feature is activated, no paid calls are introduced, and current text coverage does not increase by itself. A later explicitly reviewed correction clearance workflow is needed. Citation limits can truncate exploration; callers must check status and the truncation flag.

References: [OpenAlex API](https://help.openalex.org/api/), [authentication](https://help.openalex.org/api/authentication/), [pricing](https://help.openalex.org/access/pricing/), [OpenCitations Index v2](https://api.opencitations.net/index/v2/), [Unpaywall](https://unpaywall.org/api), [Unpaywall format](https://unpaywall.org/data-format), [Crossref Retraction Watch](https://www.crossref.org/documentation/retrieve-metadata/retraction-watch/).
