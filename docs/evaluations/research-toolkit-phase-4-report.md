# Research Toolkit Phase 4 — Engineering and emerging knowledge

[Design](../designs/research-toolkit-phase-4.md) · [ADR 0034](../adr/0034-engineering-signals-and-source-lineage.md)

## Implementation

Five typed, explicitly opt-in capabilities: public GitHub repository search/exact project/latest release metadata, bounded Hacker News official feed and story metadata reads, Bluesky public posts linking original resources, Context7 official documentation links/version status, and exact approved RSS feed discovery. They share the global research ledger and capped HTTP clients. Every HN fan-out item consumes a separate reservation. Public post/comment bodies, Context7 rules/code/text and RSS descriptions do not become evidence. No provider account or API token was created, no live provider request was made and no production activation is included.

Each provider signal is owner scoped with an immutable observation and resource lineage. Canonical repository URL and separately related documentation/release pages prevent cross-post inflation; author and engagement information is descriptive metadata, not an evidence score. Recency uses distinct observed resources, not posts; trend remains unknown without sufficient history. A metadata-only emerging lead does not qualify as evidence on either the legacy or evidence-first path. Following an authorized Phase 3 extraction, an actual qualified opportunity retains distinct discovery origins while carrying only the acquired text's evidence provenance.

## Matched three-topic source-discovery test

The test uses actual Fastify/Effect/PostgreSQL and original synthetic provider response fixtures. Both arms have exactly three outbound-attempt slots. The keyword-only arm searches GitHub three times, returning the same project. The multi-source arm searches GitHub, follows a Bluesky-linked repost of the same project, and obtains a distinct official source link from Context7. Intended relevant target URLs are predeclared. A duplicate repost adds a traceable origin but not a new source or independent support.

| Topic | Repeated GitHub search | Multi-source route | Calls each |
|---|---:|---:|---:|
| Closing the AI verification loop | 1 distinct resource | 2 distinct resources | 3 |
| Inference engineering | 1 | 2 | 3 |
| Quarks | 1 | 2 | 3 |
| Total | 3 | 6 | 9 |

Same three original projects, 3→6 unique relevant fixture resources, three→nine provider signals, zero newly authorized evidence-text documents in both arms. All three matched tests passed. This proves cross-provider breadth and lineage semantics under a fixed synthetic response mapping, not actual real-world recall or learning-quality gains.

A separate PostgreSQL integration test exercises all five providers, GitHub exact resolution/latest stable release, explicit default-deny/owner consent, shared quotas and individually metered HN feed/item requests, version status, cross-post deduplication and private observation isolation. The selected repository has four traceable discovery origins. Before text acquisition there is no qualified opportunity; afterward the Phase 3 acquired source becomes a qualified opportunity with four **discovery origins and one evidence source**, rather than four corroborations. Historical link edits preserve audit provenance. Unit tests verify unique-resource novelty, explicit insufficient history, safe project normalization and rejection of oversized response collections before traversing arrays.


## Verification

233/233 local tests passed (94 unit, 109 integration, 30 desktop/mobile browser), strict package/test TypeScript, formatting, changed-file lint with no remaining findings, architecture boundaries (474 modules), compiled build and startup/shutdown/restart. The HN story ID and source identity are verified before corpus insertion, and edited social links retain historical discovery provenance. All unrelated external transport is forbidden by the fixture harness.
- Frozen deterministic Phase 0 (20 cases): 56/56 essential extraction and delivery, 63/63 exact citations, 58/58 retrieval recall, 60/60 question retrieval, 60/62 retrieval precision, zero quality/safety violations. All unchanged.
- Frozen 28-case shadow learning regression: 69/119 technical outcomes, 61.07% macro, 23 technical ready and five no-opportunity, 116/116 valid citations, 113 charged versions. Every case matches Phase 3 disposition, exact outcome paths, coverage, answerable coverage, precision-at-5, citations and document charges. New providers are disabled in this regression; it is not a live acquisition gain.
- The prior Phase 3 matched full-text intervention remains exactly 0/9 → 8/9 delivered essential findings, with 2/3 verification, 3/3 inference, 3/3 quarks. Nine archived Crossref/arXiv arms reproduce the same project-independent technical package outcomes and provenance: legacy cold 0/3 ready, gateway cold 2/3 ready, augmented 3/3 ready. This is regression evidence, not new real-web retrieval.
- [Machine-readable summary](research-toolkit-phase-4-summary.json). No live LLM or provider request; the existing independent semantic judge remains a separate authorized evaluation workflow.

**Decision:** publish the default-disabled candidate and proceed to Phase 5. The measured improvement is discovery breadth and defensible source lineage, not learning coverage in the unchanged default corpus. Phase 5 should route appropriate research methods for different objectives and decide when to pursue additional approved source content, within a bounded budget.
