# ADR 0036 — Claim verification and revalidated research memory

- **Status:** Accepted for owner-opt-in candidate.
- **Date:** 2027-01-02

## Context

A source passage may be topically relevant yet fail to support a claim. Repeated investigations should reuse expensive verification only when scope, exact text, source version, and verification policy remain valid. Source count and engagement cannot be treated as independent corroboration.

## Decision

- Verify bounded pairs from an existing, owner-scoped evidence bundle, prioritizing known conflicts and a bounded related passage omitted by the extractor when available. Require an exact, current authorized document and passage span (including extraction locator). Keep literal support and explicit polarity checks authoritative; optional structured semantic judgments must cite an exact substring from the actual passage with a known pair ID. Unrelated, uncertain, qualifying and contradicting outcomes are distinct. Numeric mismatch, negation mismatch, ungrounded quotations, unknown IDs, duplicate decisions, injected instructions, title-only and discovery-only content cannot strengthen a claim. Do not infer factual truth, causal generality or learner comprehension from text entailment.
- Use a single shared AgentClient with a typed port, separate mapper, explicit owner consent, public-scope and public-access source text only, withholding mixed-source bundles and their derived claims, bounded token/cost reservation and one persistent semantic dispatch claim per run. An earlier request that never reserved a model may be explicitly approved later; concurrent claims cannot overwrite a charged reservation. A failed, interrupted or uncertain dispatch is never silently replayed. A model is optional and disabled when not configured. Independent semantic evaluation is separate from this feature. Existing exact-attribution pipeline remains conservative.
- Persist owner-scoped reports and cached current pair decisions bound to a SHA-256 fingerprint of statement, exact source/version/offset/locator/content hash and verification policy/model identity. Revalidate current learner rights, source version, quarantine/publication status and exact passage before every reuse; after a model call, revalidate again. Changed sources invalidate dependent assessments rather than reuse text from an old version. Store IDs, decisions and methodology/lineage indicators, not new private snippets or model prompts. A persisted audit surfaces contradictions and stale selected claims to package freshness/handoff.
- Lineage merges equal DOI, canonical originating GitHub project or URL, source-body digest and identical normalized text, including transitive ties. Distinct lineage groups do not by themselves prove independent studies. Methodology indicators record reported study design, sample/data, baseline, conditions and limitations from authorized full text. Abstract-only material is explicitly unable to establish methodology.
- Extend optional memory search with model-tagged caller embeddings using existing pgvector document-version embeddings, matching exact model/dimensions and a bounded cosine distance. Semantic retrieval is only candidate selection; it excludes expired or superseded memory and rechecks access and exact content. No embedding provider call is implicit. This complements existing remembered-source discovery and per-pair investigation reuse.
- Tool intelligence reorders only alternative providers of the same capability for the same objective class when both have at least five observed calls, no uncertain reservation, and a meaningful difference in measured source/candidate yield. History is owner scoped, never alters declared capability authority or stored plans, and is not a semantic quality score.

## Consequences

Advanced verification and memory can reduce repeated verification work and expose unsupported or contradictory claims without bypassing current source rights. Semantic coverage depends on the configured model and public source material. No automatic live calls, production provider activation or main merge is implied.
