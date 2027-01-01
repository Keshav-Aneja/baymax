# 05 | Select teachable groups and validate the handoff

[Implementation guide](README.md) · [Previous](04-targeted-retrieval-and-gap-repair.md) · [Next](06-learner-journey-and-recommendations.md)

**Assignment** — Replace reason-count sorting on the candidate path with coherent, evidence-backed selection. Require an independently recomputed verdict. Requires 03 plans and 04 criterion support. Read ADRs 0014–0019 and 0023. Prepare a numbered ADR for typed partial results, legacy compatibility and storage before enabling behavior changes. The experience in 06 consumes this output.

## 1. Preserve research identity and add a teaching assessment

Read R `evidence/atoms.policy.ts`, `curation/curation.policy.ts`, `curation/curation.service.ts`, `orchestration/critic.policy.ts`, `orchestration/handoff.service.ts`, `memory/memory.service.ts` and `memory/memory.policy.ts`. Today an atom inherits run depth, has one source-reported explanation, and can qualify a package by itself. The critic compares selected atoms to persisted originals. Never mutate stored atoms or replace their claims with generated prose.

Add C `research-curation/lesson.ts`, R `curation/teaching-fit.policy.ts`, `lesson-selection.policy.ts` and `orchestration/lesson-critic.policy.ts`. Reuse 03 coverage and links. Strict internal shapes follow.

```text
Fit = {atomId, level:Depth|unknown, basis:reviewed|rule|unknown,
       requiredConceptIds:Id[], unexplainedTerms:text[], reasons:Id[]}
CheckBinding = {questionId, conceptId, criterionIds:Id[1..32], reviewVersion,
                answerClaimIds:Id[1..50]}
Unit = {id, runId, outcome:text[1..500], facetIds:Id[1..8], atomIds:Id[1..50],
        links:CriterionLink[1..100], fits:Fit[], afterUnitIds:Id[],
        check:CheckBinding, minutes:int[1..180], contentRevision:Id}
Gap = {facetId, criterionIds:Id[], reason:GapReason, nextAction:Action}
Action = clarify | learn-prerequisite | seek-evidence | review-conflict |
         shorten-session | schedule-next | replan | choose-another
Verdict =
  {status:ready, unitIds:Id[1..20], coveredFacetIds:Id[1..8]}
  | {status:partial, unitIds:Id[1..20], narrowerOutcome:text[1..500], gaps:Gap[1..32]}
  | {status:blocked, gaps:Gap[], reason:GapReason, nextAction:Action}
RunDecision = {runId, planVersion, policyVersion, research:Coverage,
               delivery:Coverage, units:Unit[], verdict:Verdict}
```

Unit and verdict IDs are session-local references to locked evidence. Each run has at most eight facets. Store all run decisions for a multi-run package. Reject empty ready, partial without gaps, blocked with units, duplicate IDs, unknown evidence and required checks without backing. A top-level ready session requires every promised contributing run to pass. One declined objective cannot disappear from the summary.

## 2. Make level independent of research effort

- For newly produced candidate atoms, replace the run-depth mapping with a content-only estimate. Keep the v1 enum. Use reviewed source-level metadata where present. Otherwise label a short explicit definition with no unexplained technical terms introductory, ordinary exposition intermediate, notation or two or more genuinely unexplained specialized terms technical. Advanced requires reviewed evidence of specialized preparation. Use an intermediate compatibility value if unknown and keep `Fit.level=unknown` authoritative in the new gate. Historical atoms stay immutable.
- Derive learner fit separately using confirmed prerequisites, scoped knowledge confidence, due reviews, explicit depth and available explanation. Determine unexplained terms from identified concepts or recognized notation, ignoring defined terms and names. Never infer mastery by reading speed, requested mode or interest. A confirmed unmet prerequisite blocks dependent units. Unknown preparation calls for a reviewed bridge or check. A reviewed accessible explanation can use a technical source when every factual statement remains traceable.
- Begin with reviewed teaching units. Define an R-owned `TeachingMaterials` read port under `src/ports/teaching-materials.ts` returning immutable approved bindings for permitted concepts, criteria, exact evidence versions and check IDs. Wire an empty safe default and a typed synthetic adapter for tests. 06 provides the production adapter. Missing content or answer support can yield research coverage but cannot yield a ready learner session. Keep separate counters for research sufficiency and material availability. Never instantiate a fake question or import test data into production.

## 3. Form and select whole groups

1. Reuse the existing provenance, lexical anchor, factuality, mastery, due review, exclusions, conflict and prerequisite filters. Inspect cross-run passages, including adverse evidence in unresolved follow-ups. Keep existing hard blockers. A partial outcome is possible only for an independently viable subset that passes all hard gates. Never drop an inconvenient conflicting passage. If a blocker affects the whole run, withhold it.
2. Map supported atoms to 03 criteria. Form candidate units from reviewed materials with all declared dependencies and answer evidence. Pair each requested comparison with its dimension, each explanation with its consequence, and each experimental observation with the scoped inference when promised. A definition plus a check can satisfy a definition-only promise. An unanswered mechanism cannot. Do not require arbitrary claim or source counts.
3. Estimate minutes from the reviewed visible words using `ceil(words / 160) + 1` for one check, minimum two. Include any required worked example and answer explanation in words. Charge one extra minute for a required interaction beyond the check. Keep estimates provisional. To preserve v1's exact item-sum invariant, allocate at least one minute per selected atom and use the greater of that count and the group estimate. Split whole remaining minutes in descending word share with stable ties. No atom is selected or charged twice. Do not split a unit to meet time.
4. Use `min(request limit, effective learner limit, remaining session allocation)`. In each ranked run compute gain per eligible group from the currently uncovered criteria. Example starting score follows. All coefficients are policy-versioned experiments.

```text
gain = 4 * newlyCoveredPromisedCriteria
     + 2 * newlyCompletedPromisedFacets
     + 1 * requiredBridgeOrDueReview
     + 0.5 * newIndependentSupportWhenNeeded
     - 1 * redundantAssertions
priority = gain / incrementalWholeMinutes
```

5. Take the best fitting positive group per run each round. Reserve remaining prerequisite-chain minutes before admitting a dependent group. Break ties by more completed essentials, better level fit, fewer minutes and normalized content key. After greedy selection, try one swap that strictly increases complete essentials without breaking a dependency or losing a previously complete promised outcome. Use a brute-force oracle on tiny fixtures only. Sequence by dependencies, then declared role and stable key. Compute final reasons from the actual choice. Preserve rejected candidates and why.
6. Stop when no additional promised gain fits. No incentive to fill leftover time. Run the delivery reducer again on only the final sequence. Missing material solely due to time yields a scheduling action, not a new search.

Worked example — six minutes, a two-minute complete definition, a three-minute complete mechanism and a two-minute specialist detail with no promised criterion. Choose the first two in order and leave one minute. With two minutes and both promised, offer only the independent definition as partial. If the plan initially promised only the definition, it is ready for that session and the mechanism stays in parent backlog. A mixing-only group cannot pass the beginner objective. Recreate 01 tie tests with equal declared costs and a reviewed check for the definition.

## 4. Store decisions and protect existing callers

Add P `research-curation/lesson.migration.ts`, `lesson.repository.ts`, `lesson.validators.ts` and the corresponding R curation repository methods. Use the next migration. A minimal private table follows.

```sql
CREATE TABLE research_lesson_decisions (
  user_id text NOT NULL, run_id text NOT NULL, package_id text NOT NULL,
  package_version integer NOT NULL, policy_version text NOT NULL,
  definition jsonb NOT NULL, PRIMARY KEY(user_id,run_id),
  FOREIGN KEY(user_id,run_id) REFERENCES research_package_runs(user_id,run_id),
  FOREIGN KEY(user_id,package_id,package_version)
    REFERENCES research_knowledge_packages(user_id,id,version)
);
```

Validate that the run → package mapping matches the same package composite key in the transaction. Add a composite uniqueness/FK if needed. Save package, all decisions, dependencies, freshness, transitions and permitted memory in the same transaction through the bound repository. A retry reads the entire saved run set and its decisions. A different run set or changed policy on the same key is conflict. Never curate twice. Inject failure after the package write to prove rollback.

**Compatibility rule.** During shadow compare candidate and baseline without a second persisted package. On the approved path, materialize an internal package with the exact selected items, including a useful partial. Use existing legal transitions through validating to completed for runs that contributed valid research, while learner readiness remains a separate result. With no eligible units use existing blocked/deferred behavior. A completed research run is not a completed lesson. Ensure partial decisions never create public memory, even when the underlying research package looks qualified. Do not export private fit or assessment data to memory.

For any package containing partial/blocked promised work, the v1 handoff must return `ready:false`, `quality:blocked`, reasons and **no package**. Keep the existing v1 contract literal 1, HTTP paths and binary states. Prevent bypass through raw package inspection or direct curate responses. For candidate partial packages return a sanitized blocked v1 projection with empty sequence, target/assumed knowledge, takeaways, misconceptions and decisions, zero estimated minutes and generic safe reasons. Keep original artifacts internal for validation. Apply the same projection to every outward v1 package path. Legacy history retains historic behavior but is unassessed on the new surface. Keep candidate records identifiable after rollback.

## 5. Recheck independently at read time

The new service must reload the persisted plan, run bindings, source versions, assessments, check revisions and claimed unit links. Reuse `critiquePackage` on internally selected research and `ResearchMemory.checkPackage` for real freshness. Re-evaluate all rules from authoritative data, ignoring cached verdicts. Verify actual question IDs, exact support, owner, completed contributing runs, delivered criterion completeness, concept fit, check availability, nonempty scope, minute sum and topological order. Re-read current context before responding. Fail closed on divergence. A stale result withholds content even if the old verdict was ready. Do not use a sanitized v1 projection as the input to this check.

Expose a new owner-only POST `/api/v1/research/runs/:id/lesson-handoff` with strict empty body in A `research-curation/routes/ranking.routes.ts` plus scoped validators/mappers. Use `contractVersion:2` in the new result only. Return run ID, status, checkedAt, safe gaps, parent remainder and current public unit references for ready/partial only. Include narrowerOutcome for partial. Blocked contains an action and no units. Omit raw claims, learner history and answer keys. Apply existing error mappings for invalid IDs, authority and missing resources. 06 loads verified learner content separately.

## Verification and handoff

```powershell
node --import tsx --test tests/unit/research-curation/lesson-selection.test.ts tests/integration/research-curation/lesson-handoff.test.ts
```

Create suites for all decisions, altered links, wrong scope, stale document, changed profile, missing check, dependency cycle, one failing run among two, first-write rollback, retry, concurrent curate, mixed partial memory and every v1 exit. Require 100/100 definition wins on the controlled tie probe, unchanged difficulty across all depths and at least one valid complete positive control. Run common gates. Report v1/v2 state counts and exact divergence reasons. Rollback disables serving new lessons and keeps v1 suppression for stored partials.
