# 04 | Retrieve for specific questions and repair missing evidence

[Implementation guide](README.md) · [Previous](03-objectives-and-shadow-coverage.md) · [Next](05-lesson-selection-and-handoff.md)

**Assignment** — Use 03's frozen plan and 02's allowance to find missing answers inside the authorized corpus. Requires a versioned objective and a way to compute criterion support. Read ADRs 0010, 0012–0016, 0018, 0023 and 0024. Keep the personalized external query exactly as approved. Keep v1 educational readiness in shadow until 05.

## 1. Group the work before making queries

Add K `discovery/query-plan.policy.ts`. Inputs are the scoped objective plan, permitted canonical labels and aliases, current gaps and remaining query budget. Output a stable ordered list of private search groups.

```text
SearchGroup = {id, planVersion, facetIds:Id[1..8], criterionIds:Id[1..32],
               purpose:foundation|mechanism|application|evidence|limitation,
               primary:text[1..300], alternate?:text[1..300], dependsOn:Id[0..7]}
```

Build groups by subject, relation and requested evidence type. Sort essential foundation groups before applications, preserve explicit goal priorities and topological order. An instructional dependency need not delay independent evidence gathering. Set search dependencies only where a query actually requires earlier results. Reject unknown IDs, cycles and duplicate normalized queries. Preserve every unscheduled criterion as open. Generate a compact subject + property + object + condition query from goal terms. An alternate uses a scoped alias or an unused relation term. Avoid generic “evidence evaluation” suffixes. Drop optional terms before truncating a meaningful phrase. Missing safe canonical labels never justify externalizing private text.

Update K `opportunities/opportunities.service.ts` to try additional local groups when the initial set lacks coverage potential. Keep K `orchestration/personalized.handler.ts` responsible for the total allowance and existing external constraints. Count every local search including advice and refresh. Reserve at least one initial local lookup when permitted. Protect remaining intents with one lookup apiece before extras. In a single-intent ten-query example, one baseline plus three local groups, two explicitly authorized attempts and one refresh consume seven. No need to spend the remaining three. No new automatic calls on a weak-but-qualified candidate. If the caller budget is zero, log deferral and do no work.

Keep the mapping logic in K. Expose search groups to R through the read-only input adapter using the pinned plan, without importing K code into R. Persist the exact groups with the run before execution. In R `research/brief.policy.ts` map up to eight groups to `ResearchQuestion` via group IDs. Respect 500-character question, 300-character query and eight completion-criterion limits. Use the original promise for completion. An optional legacy planner cannot replace the group IDs or broaden scope. Use deterministic groups for the candidate path through 07.

## 2. Rank and diversify within a bounded pool

Update R `src/ports/research-retrieval.ts` and A `research-curation/adapters/research-retrieval.service.ts` together. Add an optional internal search context for group and prior version keys. Legacy calls without it retain their contract. Apply 02 admission checks first. Preserve source rank and origin for the trace. New K `discovery/answerability.policy.ts` returns a score and feature breakdown. Begin with these testable weights, version them, and compare against the existing scorer.

```text
potential = 0.30 subject + 0.30 relation + 0.15 requestedRole
          + 0.10 levelFit + 0.10 sourceFit + 0.05 baseScore
```

All terms are in [0,1]. Subject is 1 for an unambiguous phrase/alias in usable text, 0.5 for title-only, 0 otherwise. Relation is 1 for a matching subject and requested predicate/object in one admissible sentence, 0.5 for related terms across the description, 0 for incidental mention. Requested role is 1 for matching definition, example or observation cues, 0.5 unknown, 0 contrary. Level fit is 1 for a plausible fit, 0.5 unknown, 0 for clear mismatch. Use only available cues in 04, then reuse 05's validated signals where available. Source fit is 1 for an appropriate known type and current scope, 0.5 unknown, 0 for known mismatch. Use the existing bounded normalized base score. No subject signal means reject unless an exact permitted target alias resolves. Count source fit once. Rights failures are always filtered out.

For each question, take the highest potential candidate then choose greedily by `0.70 * potential + 0.25 * newCriterionFraction + 0.05 * newSourceGroup`. New fraction is the proportion of the group's still-unrepresented criteria with plausible relation signals. Zero remaining criteria means zero bonus. New source group is 0/1. Break ties with 02's content key. Do not equate predicted coverage with actual support. Use acquisition-order permutations and technical distractors to measure this heuristic. If the pool omits labeled spans, inspect the SQL cutoff before changing weights.

Example — a text with all five fit features 1 and base score 0.6 scores 0.98. A topical specialist result with subject 1, relation 0, role 0, level 0, source fit 0.5 and base 1 scores 0.40. The second can still win on an explicitly advanced goal. Add arithmetic and reversal tests.

## 3. Track exactly which criterion a follow-up can close

Read R `gaps/gap.policy.ts`, `gap-resolution.service.ts`, `research/question-reservation.handler.ts`, `orchestration/advance.service.ts`, `evidence/evidence-build.policy.ts` and `synthesis/synthesis.policy.ts`. Existing `resolveGap` can accept any follow-up atom for a gap with no claim IDs. Existing follow-up construction passes empty prerequisites. Fix both on the candidate path.

- Compute research coverage using 03 from primary evidence. Open one criterion gap for each unsatisfied promised criterion, keeping source omissions, disagreements, prerequisite and freshness gaps independently. Never suppress an existing safety blocker. The existing gap list cap is 40. Reserve space for blockers, preserve all other criteria in the coverage report, and fail closed if a blocking gap would be dropped.
- Keep existing gap types and statuses. Add P `research-curation/criterion-gaps.migration.ts`. Store search groups in `research_search_groups(user_id,run_id,group_id,definition jsonb)` with composite primary key and run FK. Store repair work in `research_criterion_actions(user_id,run_id,gap_id,criterion_id,action_key,definition jsonb)` with primary key `(user_id,run_id,gap_id)`, unique `(user_id,run_id,action_key)` and composite FK to `research_gaps(user_id,run_id,id)`. All columns nonnull, keys text. Validate definitions before saving and on read. One row per attempted action. Persist groups with the brief, action with reservation and outcome with usage. Use a distinct gap ID for a second strategy so the first follow-up bundle is never overwritten.
- Each action stores group ID, planVersion, criterion ID, strategy, visited version keys, before/after state, charged units, gain and stop detail. Use a scoped action key from plan revision, criterion, normalized query, permitted corpus snapshot and strategy. Prevent identical retries. Distinguish a resumed investigating action from new work.
- Rank legal actions with existing `gapPriority(importance,gain,cost)`. Start importance 1 for promised essentials, 0.5 for extensions. Gain = predicted support probability × fit probability. Start support 0.8 for unused direct evidence candidates, 0.5 for unused aliases, 0 if exhausted. Fit 1 for a teachable in-budget answer, 0.5 uncertain, 0 for time-only deferral. Estimated cost is reserved local document count, minimum 1. Preserve request minimumPriority (cycle default 0.2). Tie-break by plan order and criterion identity. Defer time, missing preparation and permission gaps to the appropriate next action.
- For each attempt, guard the lease and current opportunity. Reserve before dispatch per 02, search outside the transaction, pass actual prerequisite IDs, apply the same passage, attribution, source omission, conflict and freshness checks as initial work. Include every prior passage for contradiction checks. Compute criterion support again. Mark resolved only when the specific criterion newly passes and its scoped evidence is fresh. A new paper, new wording or unrelated claim is zero gain. Do not mutate an existing synthesis into a new empirical claim.
- Persist every follow-up for inspection. Resolved criterion evidence is eligible for 05 subject to its own checks. Unresolved follow-ups may contribute conflict evidence only. Do not mark a disputed gap resolved merely because it acquired another citation. Recompute the final coverage over all eligible groups once more.

## 4. Stop deterministically

Stop on all promised criteria supported, unavailable authorization, stale context, request cap, either run budget exhausted, no action above threshold, deadline, or two consecutive zero-gain actions. Allow at most one alternate per criterion. Reconstruct streak and attempts from durable action rows after restart. Preserve the stricter of the cycle's maxFollowups and remaining units. Keep legacy `GapReport.stopReason` values. Map no-progress to `no-high-value-resolvable-gaps`, cap/deadline to `bounded-research-limit`, budget exhaustion to `research-budget-exhausted` and genuine completion to `complete`. Expose the specific detail in private diagnostics. No authorized evidence produces a scoped acquisition suggestion to K, never an outbound call from R.

## Verification and handoff

```powershell
node --import tsx --test tests/unit/knowledge-opportunities/query-plan.test.ts tests/unit/research-curation/criterion-repair.test.ts tests/integration/research-curation/targeted-retrieval.test.ts
```

Create these suites. Show a KV reuse statement leaves a capacity criterion open, a scoped memory-to-batch explanation closes it, an unrelated bug cannot, and a timing-only omission schedules no retrieval. Test a prerequisite on follow-up, simultaneous question collisions, duplicate aliases, no-progress restart, retained adverse evidence, rate-limited prior acquisition and a failed settlement rollback. Run 01 paired reports for query grouping, answerability, diversity and repair independently. Require held-out supporting-source recall improvement at the same caps before promotion. Run common gates. Hand over trace examples, strategy version, measured deltas and remaining earliest losses. Disable new groups on new work to roll back. Preserve existing bound runs.
