# Work order 04 — Research the upcoming sessions

**Status** — Proposed. [Series index](README.md) · [Curriculum planning](01-curriculum-planning.md) · [Reviewed lesson authoring](02-reviewed-lesson-authoring.md) · [ADR 0041](../../adr/0041-curriculum-session-research-briefs.md)

[Implementation prompt](implementation-prompt-04.md)

## Outcome

Resources should answer a question in a specific lesson at the learner's level. When Baymax cannot find sufficient permitted material, it should identify the criterion that remains open and offer an honest next action. It should also recognize when the evidence is already in the corpus and needs a better link or explanation.

The frozen benchmark delivered 69 of 119 required technical outcomes. Of the 50 misses, the report classified 39 as absent permitted supporting text, nine as retrieval losses, and two as selection losses. The three categories imply different interventions. The original verification-loop fixture illustrates a selection failure despite the necessary authorized sentence being present.

## Flow and ownership

1. Build a private brief for the next two planned study days by default, within the current candidate's caps and on explicit preparation. Knowledge Opportunity derives each brief from the bound objective plan. It carries a level, a learner-independent question for each essential criterion, known evidence IDs, desired resource attributes, and time. It includes no full learner history. Dedupe work by owner, objective/criterion revision, strategy, and rights context.
2. Search the owner-authorized local corpus first. Reuse current evidence from existing runs and memory only after the existing version and rights checks. Search by criterion and use scoped adjacent context to judge a candidate that depends on an antecedent. Keep contextual relevance, exact evidence support, and proposed teaching use separately inspectable.
3. Where local work is insufficient, prepare a public query and capability plan for explicit owner approval. Present the exact outbound query. Respect provider enablement, data scope, declared inputs, budgets, and acquisition consent. The private brief, unpublished learner artifacts, and private source snippets stay inside Baymax. An approved provider result is a lead. Authoritative support requires permitted source access, a current version and verified span.
4. Return an owner-scoped packet that identifies each criterion as supported, conflicted, uncertain, or missing with a typed reason. Examples include no authorized text, prior retrieval missed the span, curation rejected available support, and deadline or budget exhausted. Teaching consumes eligible evidence and independently validates the draft. Approved revisits to a changed curriculum revision rebind future work and revalidate evidence.

### Resource fit

| Lesson need | Useful resource | Eligibility check |
| --- | --- | --- |
| Understand an event-driven bot lifecycle | Foundational diagram, video segment, or explanatory article | The resource shows the full path from event to durable result at an introductory level |
| Implement duplicate-event handling | Official documentation or a runnable fixture example | The documented behavior matches the relevant version and explicitly covers retries |
| Evaluate an empirical system claim | Original paper or technical report | The versioned passage supports the claim under stated conditions |
| Discover practitioner approaches | Public discussion or a video link | Preserve originating source lineage. Treat links without inspected support as supplemental leads |

Show the learner what each selected resource helps them do, which section to use when known, and an estimated effort. Start with a small core set and an optional resource shelf. Keep evidence eligibility independent of presentation format or popularity. Use a lawful transcript or exact locator when available. Unsupported media references can remain discoverable without counting toward criterion coverage.

## Contracts and consistency

- The private brief and packet pin owner, curriculum revision, objective version, criteria, budget, policy, and permitted source references. Bind packet items to canonical document versions and exact locators. Persist reasons separately from user-visible resource suggestions. Keep these brief and packet shapes scoped to the consuming workflow.
- Reuse targeted search groups, Research Gateway, capability routing, authorized full-text acquisition, Research Curation, and verification memory. Use the existing provider and run ledgers for all reserved operations. A successful evidence outcome requires an independently supported claim, and it cannot inherit support from a discovery-only URL.
- Atomically bind a new brief to an existing or new research attempt and its reservation at the appropriate repository boundary. Provider work runs outside transactions. If the objective changes in flight, keep valid observations under their original revision and avoid publishing an old packet as current. Exact retries reuse recorded observations when the sources remain current.
- When the next session has adequate evidence, return its packet immediately. Avoid researching the full future roadmap. If access is missing, propose an approved alternative, an owner-provided source, or an explicitly narrower reviewed lesson. Keep the original criterion visible.

## Implementation and acceptance

1. Freeze matched source snapshots for the pilot and held-out topics. Label absent authorized evidence, evidence present but not retrieved, evidence rejected in selection, and evidence selected but insufficiently explained. Include papers, official docs, articles, and media leads at varied levels.
2. Build private brief projection and local packet assembly first. Match against current research at equal maximum calls, candidate reads, and time. Use provenance and lineage controls as hard gates. A focused oracle packet can diagnose retrieval losses, recorded separately from normal acquisition.
3. Add an opt-in preparation flow using the existing versioned public query and provider approval. Test zero provider dispatch without it, redaction, expired approvals, stale sources, excluded scopes, duplicate reservations, cancellation, failed settlement, and untrusted source text. Keep provider response replays isolated. A live acquisition check needs specific authorization and reports actual provider yield separately.
4. Exercise the first-week pilot with one ready packet, one missing authorized passage, and one source that changes before serving. Report per-criterion support and delivery, level fit, duplicate versions, approval friction, cost, and p50/p95 latency. Track whether the learner actually received a reviewed lesson and provide a denominator for blocked or deferred work.

**Exit evidence** — Curriculum-linked briefs improve useful coverage and resource fit against a matched baseline, or the loss trace identifies the limiting stage. No promotion for more links alone. The workflow can start from authorized fixtures and the local corpus.

[Final learning engine benchmark](../../evaluations/learning-engine-final-report.md) · [Targeted retrieval and criterion repair](../../adr/0027-targeted-retrieval-and-durable-criterion-repair.md) · [Full-text authorization](../../adr/0033-authorized-fulltext-and-version-provenance.md) · [Capability routing](../../adr/0035-capability-routed-research-orchestration.md)
