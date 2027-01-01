# 02 | Protect evidence capacity and stabilize selection

[Implementation guide](README.md) · [Previous](01-benchmark-and-loss-tracing.md) · [Next](03-objectives-and-shadow-coverage.md)

**Assignment** — Stop leads and repeated document versions from consuming the research allowance. Make ties independent of request identity. Requires 01's control and trace. Read ADRs 0008, 0010–0014, 0016–0019, 0023 and 0024. Keep learning-level judgment for 05. No new API or external calls.

## 1. Split discovery from research eligibility

At baseline K `discovery/discovery.service.ts` bounds search before qualification, K `opportunities/opportunity-qualification.service.ts` accepts topic-matched metadata, and A `research-curation/adapters/research-retrieval.service.ts` fills from memory and search before considering exact candidates. R `evidence/passages.policy.ts` skips leads too late.

Add K `discovery/evidence-eligibility.policy.ts`. Expose it through a named package export for the backend adapter and tests. Return a discriminated result.

```text
classifyEvidence(document, sourceIds, permittedUse)
  -> {kind:"lead", reason:"discovery-only"|"no-usable-description"|"no-provenance"|"rights"}
   | {kind:"candidate", documentId, documentVersion, sourceIds}
```

Resolve visibility, current version and permitted source usage first. Unauthorized records are excluded completely, including from the visible lead list. Never infer rights from a nonempty description. Use gateway capability and version provenance. Discovery-only wins over accidental text. Require at least one description segment eligible for deterministic extraction, including sentence-length and quarantine rules. Factor a small pure text eligibility predicate into an appropriate shared exported lower-level module if needed. Do not introduce K → R imports. Keep R's independent extraction and evidence checks. A candidate is still unverified.

1. Preserve generic discovery and raw gateway results. Add an internal evidence search purpose, unavailable through public query input. In `discovery.service.ts` filter the bounded authorized pool before the final evidence limit. Refill from that pool. For lead-heavy corpora add an evidence-only prefilter to P `knowledge-opportunities/discovery.repository.ts` before SQL limits on full text, fallback and vector paths where applicable. Keep owner predicates and full application checks. Preserve original general-search behavior.
2. Update K `opportunities/opportunities.service.ts`, `opportunity-qualification.service.ts` and `opportunity.policy.ts`. Apply the rule before overlap suppression and slicing, including direct references, exploration, advice and requalification. Revalidate existing bank candidates so `mergeDiscovery` cannot retain stale lead-only qualification. Keep leads in the corpus. No candidate means discovered or explicitly deferred, with no research run. Preserve immutable consumed/selected history. Do not silently initiate more searches. Test external-call counts when a former false qualification disappears.
3. In the backend retrieval adapter union exact currently permitted opportunity versions, fresh search hits and eligible remembered versions. Recheck each via `knownDocument` or equivalent and supply only valid current source IDs. Validate memory expiry, scope and exact substring. Exclude previously investigated IDs before ranking. Use the same evidence classifier on all paths, including fallbacks. Keep memory as a signal with at most one reused entry, never an automatic first slot. For 02 preserve existing comparable search scores and use the highest valid score per version. Record origin flags. Do not grant a manual note extra weight for being seeded.
4. Keep original bounds. For K personalized discovery take up to 25 matches for five candidates. For R request a bounded ranked pool of at most `min(100, 5 * requestedSlots + excludedCount)` with at most one memory proposal plus permitted exact candidates. Rank the union, then take the assigned slots. Record all scanned, filtered and admitted counts separately. Reuse existing overfetch where possible to avoid stacking multipliers. No new vector calls.

## 2. Allocate one budget across concurrent questions

Read R `research/investigation.policy.ts`, `question-reservation.handler.ts`, `investigation.service.ts`, `investigation-state.service.ts`, `gaps/gap-resolution.service.ts` and R's `src/ports/research-retrieval.ts`. Today three deep questions can take 4+4+4 while two iterations remain. Test this new allocation independently.

| Actual envelope | Initial work | Protected local repair |
|---|---|---|
| 12 documents / 5 iterations | 3 questions × 3 | 2 then 1 documents |
| 6 / 3 | 2 × 2 | 2 documents |
| Up to 3 / 1 | 1 question up to available cap | none |

For other envelopes reserve zero if fewer than two documents or iterations remain at run start. Otherwise reserve at most the applicable tier target, leaving at least one document and one iteration. Fix the initial ceiling at run creation. Distribute the remaining initial capacity evenly among scheduled questions in dependency order, extra slots to earlier questions. Limit per-question deep to four, others to three. Do not strand the entire allowance when the DAG has only one question. Unused initial capacity can go to repair. Unscheduled questions get an explicit unresolved reason. Follow-ups stay under the existing request cap and available units. Do not perform an extra query only to spend the reserve.

**Reservation protocol**

1. Within the existing lease-guarded transaction, read completed and investigating rows, reserve the assigned document limit and one iteration for each new question, at most two in a batch. Already investigating rows reuse existing reservations. On restart resume these before issuing new work.
2. Outside the transaction, perform bounded local candidate searches concurrently. A candidate scan is not a free extra document investigation. Use the pool only for ranking and metadata eligibility. Record scan/read counts and latency. Do not extract, call a model on, or persist extra evidence beyond the allowance.
3. Merge concurrent lists in stable question order before charging. Assign one new document per question per pass. On collision advance to the next unique eligible version. Use a map keyed by document ID and version, scoped to this run. A returned version can link to several questions when it actually matched each list. Do not treat it as answering any of them. Use a per-question list of matching versions capped by reserved slots. Count each new version once in the run and report shared links separately. Deduplicate before evidence extraction.
4. Re-read the guarded rows and check the version set under the transaction. Save all question results and settle reservations together. New usage equals prior reserved usage minus this batch's reserved units plus newly admitted unique units. Leave iteration usage intact. If a concurrent commit won, reload instead of settling twice. A failed local lookup returns unused units and a typed question outcome. Never refund an ambiguous external or model attempt. Gap exclusion uses all previously investigated versions including those yielding zero passages.
5. On lease loss reject the commit. Local retry can repeat the scan. Reconstruct charged keys from committed initial results and durable repair records. Extend P `research-curation/investigation.repository.ts` and the consumer port only where necessary. If adding durable keys, use a new migration with primary key `(user_id,run_id,document_id,document_version)`, run and document-version foreign keys, and insert in the settlement transaction. Never retrofit usage for old active runs. Version the policy at ranking and pin old runs to their allocation method. If the budget unit meaning changes, record the ADR before changing production.

Worked case — q1 ranks A,B,C,D and q2 ranks A,B,E,F. Two slots each yield q1 A,C and q2 B,E by round robin. Charge four. If only A is available to both, charge one and return three units. A appears at most once per question. No gap closes by document reuse.

## 3. Replace unstable ties without changing relevance weights

Preserve primary scores, mastery, contradiction, type and time rules. Replace final document-ID, run-ID and atom-ID tie breaks where generated identity affects learning decisions. Compare normalized assertion, sorted source canonical URL and version, field and start offset. For run ties compare stable goal and topic identity. Use a deterministic code-point comparator. Collapse exact equivalent explanations without merging opposing claims or provenance. A tie must never countermand eligibility. The definition is only guaranteed to win once 05 introduces educational scoring.

## Verification and handoff

Add `tests/unit/knowledge-opportunities/evidence-eligibility.test.ts`, `tests/unit/research-curation/document-allocation.test.ts` and `tests/integration/research-curation/evidence-slots.test.ts`.

```powershell
node --import tsx --test tests/unit/knowledge-opportunities/evidence-eligibility.test.ts tests/unit/research-curation/document-allocation.test.ts tests/integration/research-curation/evidence-slots.test.ts
node --import tsx scripts/evaluate-learning.mts --arm seed --arm seed-plus-leads --arm seed-plus-both
```

Run the four K/R eligibility combinations in the offline harness, then vary one budget/tie policy at a time. Assert no lead-only qualification or charge in the candidate path, no lost valid seed behind 25 leads, no duplicate charge across two questions or restart, stable semantic output in both orders and all 100 IDs, ceiling compliance, rollback after a failed write, denial of stale or other-owner memory, and unchanged raw discovery. Run common gates. Report lost and recovered spans and changed calls. Roll back by selecting the prior policy for new runs. Never turn a lead into evidence on rollback.
