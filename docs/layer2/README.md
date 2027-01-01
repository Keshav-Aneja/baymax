# Layer 2 — Knowledge Opportunity Engine

Roadmap: source foundation → discovery infrastructure → source intelligence → learning planner → exploration intelligence → opportunity intelligence → adaptive orchestration. Two workflows: continuous acquisition builds a reusable information corpus; personalized planning uses Layer 1's versioned context to produce supported learning opportunities for Layer 3.

Phase 1: source registry/subscriptions, public and private normalized documents, audited manual synchronization, source adapters (RSS/Atom, Crossref, arXiv; manual imports for X/articles), idempotent content versions. Use public metadata and permitted feeds, never bypass access controls. Public source acquisition uses bounded HTTPS with DNS pinning. SQLite remains the local storage implementation per ADR 0008. Provider docs: [Crossref REST API](https://www.crossref.org/documentation/retrieve-metadata/rest-api/), [Substack RSS](https://support.substack.com/hc/en-us/articles/360038239391-Is-there-an-RSS-feed-for-my-publication), [arXiv API](https://info.arxiv.org/help/api/index.html).

Phase 2: SQLite FTS5 indexed retrieval, bounded lexical-similarity fallback, source-scoped external identity and normalized DOI deduplication, provenance and citation associations, near-title overlap groups without deletion. This is an indexed lexical hybrid; provider-backed semantic embeddings and PostgreSQL/pgvector remain a future approved migration, not claimed implemented. Queries are sanitized and filtered by access scope before returning candidates.

### Phase 3 — Source intelligence

Source candidates are automatically inferred from citations in visible corpus documents, not fabricated recommendations. Candidate evidence carries document and version identifiers; rejected candidates stay rejected on rediscovery. An owner can associate a registered RSS endpoint from that origin with a candidate and trial, activate, pause or reject it. Monitoring status is scoped to the subscribing user. Evaluations are persisted by topic, with sampled relevance, citation and document-type observations and ingestion history; these are not credibility claims, and unverified dimensions are explicitly labeled. No unsolicited external fetch or model call is performed by candidate discovery.

### Phase 4 — Learning planner

The planner reads a versioned Layer 1 context through an engine-owned Effect port and backend adapter. It turns active focus, explicit goals, assessed knowledge gaps and preferences into ordered learning intents with research questions, difficulty, evidence, known/target concepts and bounded minutes. The owner can confirm prerequisite relations between visible canonical concepts; cyclic and excluded relations are rejected. Plans are immutable and idempotent by their effective content (including profile version), and do not modify the learner profile. An absent prerequisite relation is not inferred from topic hierarchy. Existing context's time budget and exclusions always win over a request.

### Phase 5 — Exploration intelligence

Proposals cover adjacent, cross-domain, emerging (recent publication) and serendipitous public-corpus discovery. All relationship types are explicitly unverified hypotheses; neither similarity nor an owner link establishes scientific truth. Daily edition slot and time budgets are enforced across repeat calls, with a seven-day repeat suppression window and persistent dismissed fingerprints. Feedback stays in exploration history, without changing Layer 1 preferences. Explicit topic exclusions, source/author exclusions and private corpus scope constrain candidates. Metadata-based filtering cannot detect unstated or hidden semantic matches, so downstream verification remains important.

### Phase 6 — Opportunity intelligence

The bank persists deduplicated learning-plan, exploration, owner-import and source-evidence opportunities with profile version, discovery reason, candidate document versions and source provenance. Corpus relevance and overlap filtering qualify candidates; unmatched objectives remain discovered for later retrieval. Repeating a build with a smaller query budget does not destroy qualified evidence or reopen consumed records. The qualified endpoint rechecks exclusions, document versions, expiry and hypothesis feedback. Owner-selected opportunities consume the edition's minute and slot budget, including a separate exploration allocation; deferral retains the candidate. The cheap priority is a discovery signal, not Layer 3's final ranking.
