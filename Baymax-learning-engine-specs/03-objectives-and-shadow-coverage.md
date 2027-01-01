# 03 | Preserve the objective and grade coverage in shadow

[Implementation guide](README.md) · [Previous](02-evidence-slots-and-stable-selection.md) · [Next](04-targeted-retrieval-and-gap-repair.md)

**Assignment** — Define exactly what the learner asked for and detect false readiness before changing live handoffs. Requires 02. Read ADRs 0009–0015, 0017–0020 and 0023. Propose a numbered ADR covering ownership, criterion semantics, scope and historical plans. Keep v1 behavior observable as the control.

## 1. Trace the present loss

K `learning-planner/learning.policy.ts` builds focus, goal, gap and interest objectives then keeps the first per topic. A second `planned` set also keys by target. R `research/brief.policy.ts` later joins active goals for all opportunity topics. A goal has topic, mode, objective, status and provenance, with no durable goal ID. `LearningIntent` has four research questions at most. R `ResearchPlan` allows eight. Do not widen these contracts or use topic ID as a unique objective.

## 2. Define private schemas

Create C `knowledge-opportunities/objectives.ts` and `research-curation/coverage.ts` with explicit exports and inferred types. Store one versioned plan per learning intent in the candidate path. Use these field names across orders.

```text
Role = definition | mechanism | example | evidence | limitation | application | comparison
Relation = defines | part-of | causes | constrains | distinguishes | illustrates |
           observes | supports-inference | applies | qualifies
Criterion = {id, requirement:text[1..500], subject:text[1..160], relation:Relation,
             object?:text[1..160], conditions:text[1..200][0..4],
             evidenceKind:explanation|worked-example|observation|scoped-result}
Facet = {id, outcome:text[1..500], role:Role, priority:essential|extension,
         clauseIds:Id[1..16], criteria:Criterion[1..4], afterFacetIds:Id[0..7],
         confirmedPrerequisiteConceptIds:Id[0..20], targetConceptIds:Id[0..20]}
ObjectivePlan = {objectiveId, intentId, planVersion, policyVersion, profileVersion,
                 mode:LearningMode, learnerDepth:Depth|unknown, priorEvidenceIds:Id[],
                 clauses:[{id,text,source:goal|review|focus|interest|bridge}],
                 facets:Facet[0..8], sessionFacetIds:Id[0..8], pendingClauseIds:Id[],
                 minutes:int[1..180], planningState:assessable|needs-clarification}
CriterionLink = {criterionId, claimId, atomId, referenceIds:Id[1..50],
                 basis:validated-rule|reviewed, basisVersion:Id}
CriterionResult =
  {state:missing, reason:GapReason}
  | {state:uncertain, candidateClaimIds:Id[]}
  | {state:supported, links:CriterionLink[1..50]}
  | {state:conflicted, opposingClaimIds:Id[1..50]}
GapReason = no-access | no-match | inadequate-support | conflict | prerequisite |
            time | level | no-run | unparsed | unassessed | no-check
Coverage = {planVersion, stage:research|delivery,
            facets:[{facetId,state:missing|partial|supported|uncertain|conflicted,
                     results:[{criterionId,result:CriterionResult}]}]}
```

Use text bounds from the authoritative goal/intent contracts. Keep original provenance privately and never truncate a clause into an easier promise. If parsing would overflow, retain the original goal reference and require clarification. Validate every clause mapped or pending, unique nested IDs, referenced concepts permitted, known dependencies, acyclic order and prerequisite closure. An assessable session needs at least one essential. No matching rule means uncertain or missing. A facet is supported only if every required criterion passes. Conflict takes precedence, then partial when some pass, then uncertain, then missing.

## 3. Build a bounded deterministic plan

Add K `learning-planner/objective.policy.ts` and `objective-identity.policy.ts`. Update `learning.policy.ts` and `learning.service.ts` in the candidate arm.

1. Group by allowed topic. Preserve each distinct active goal. Apply focus as urgency, attach interests as context, and keep due review or misconception repair as separate work. Generate a generic focus/interest goal only if no explicit compatible objective exists. Deduplicate by normalized objective plus mode and target. Deduplicate shared prerequisite work separately. Preserve disabled topics, temporary budgets, exploration and owner-confirmed prerequisites.
2. Split explicit clauses on sentence boundaries and controlled enumerations. Preserve named phrases, negation, units and qualifiers. Inherit the governing verb for lists. “Explain X and compare Y with Z” has two outcomes. “Compare X and Y” has one relation with both operands. “Why does X limit Y?” requires the relation and a mechanism. “What evidence supports X?” requires observation and scoped inference. “Define X” requires a category or defining property. Do not fill missing answers from benchmark labels. Unknown syntax, ambiguous referents or broken dependencies become visible pending clauses. A broad introductory request may propose definition plus a familiar example, marked provisional until scope is clear.
3. Resolve concepts by exact normalized aliases in the scoped registry. Ambiguous aliases remain unresolved. Owner-confirmed concept prerequisites come from `learning-graph.policy.ts`. Inferred teaching dependencies only order facets. Explicit depth uses `context.effective.content.depth?.value`. No value means unknown, even if v1 uses intermediate. Mastery requires Layer 1 evidence. Default to a bridge for unfamiliar foundational terms, allow a diagnostic, and preserve review-due material.
4. Choose prerequisites first, then explicit introductory definitions, then mechanisms, examples, evidence and extensions as appropriate for the requested action. Take a dependency-closed prefix within the intent time allocation. Use conservative initial estimates of 2 minutes per elementary explanation, 3 per mechanism or comparison, plus 1 minute per check group. Do not promise more when less than a whole group fits. Record time deferral. Keep all other explicit outcomes as visible parent backlog. Never revise the promise after seeing evidence.
5. Compute private objective identity from owner, canonical topic, mode and normalized set of explicit clauses. Clause key derives from semantic content, not position. Facet and criterion keys use role, normalized subject, relation, object and conditions. Reordering equivalent clauses preserves their keys. Compute plan revision over canonical content, scope, profile, prerequisites, budget and policy version. Ensure the candidate intent ID also incorporates a digest of those inputs before writing the learning plan. Avoid a circular hash by computing intent identity before planVersion. Do not include timestamps.

Example — “Define a quark and explain why isolated quarks are not observed” gives definition and confinement explanation, ordered. With just enough time for a definition group only, confinement is backlog. With both promised, the definition alone is partial. A mixing statement matches neither criterion. A separate objective about mixing can admit that material.

## 4. Persist and transport the exact promise

Add P `knowledge-opportunities/objectives.migration.ts`, validators, mappers and repository functions. Register the next migration. Example minimum keys follow.

```sql
CREATE TABLE knowledge_objective_plans (
  user_id text NOT NULL, intent_id text NOT NULL, plan_version text NOT NULL,
  learning_plan_id text NOT NULL, profile_version integer NOT NULL,
  definition jsonb NOT NULL, PRIMARY KEY(user_id,intent_id),
  UNIQUE(user_id,intent_id,plan_version),
  FOREIGN KEY(user_id,learning_plan_id) REFERENCES knowledge_learning_plans(user_id,id)
);
CREATE TABLE research_run_objectives (
  user_id text NOT NULL, run_id text NOT NULL, intent_id text NOT NULL,
  plan_version text NOT NULL, PRIMARY KEY(user_id,run_id),
  FOREIGN KEY(user_id,run_id) REFERENCES research_runs(user_id,id),
  FOREIGN KEY(user_id,intent_id,plan_version)
    REFERENCES knowledge_objective_plans(user_id,intent_id,plan_version)
);
```

One immutable intent can recur in several learning plans. Retain its first creating plan and verify content equality on conflict. To resolve a given learning plan, read its saved intent list and join by owner/intent, not by first creating plan. Keep research SQL in the R adapter. Add `saveObjectivePlan` and `objectivePlans(owner,intentIds)` to K's learning repository. Save plans alongside `saveLearningPlan` in the existing transaction. Add scoped read through LearningPlanner. In A `research-curation/adapters/research-input.service.ts` read plans for eligible intent IDs inside the existing context version checks. Extend R's `ResearchInput`. In R `ranking/ranking.service.ts` bind the exact revision in the same transaction as `saveBatch`. The session-key retry must return that binding. Never pick the most recent plan by topic. Legacy, exploration and direct-import runs without a plan remain unassessed for the new gate.

## 5. Shadow the proposed verdict

Add R `evidence/criterion-support.policy.ts` and `curation/coverage.policy.ts`. Start with exact admissible claims, existing relevance checks and validated relation patterns. A definition must state the requested subject and an identifying class or property in the same supported assertion. Comparisons need both named objects and the requested dimension. Guard against negation, hedges, source omissions and mere mentions. For unfamiliar or ambiguous relations require a versioned reviewed link with exact scope, otherwise uncertain. No lexical hit alone is sufficient. Check all claims against conflicting passages. Allow multiple criteria per claim only with a separate justified relation per link.

Compute research coverage on eligible evidence, then delivery coverage restricted to selected atoms and references. Never credit unselected evidence. Shadow outcomes are `complete`, `incomplete`, `unassessed` with reasons, never real readiness. Evaluate in 01 without committing a second curation. For zero opportunities, no selected run or insufficient time, derive a scoped report from the saved plan, bank and cycle results with missing criteria and a next action. Never create a fake run. Keep the shadow result private.

## Verification and handoff

```powershell
node --import tsx --test tests/unit/knowledge-opportunities/objective-plan.test.ts tests/unit/research-curation/criterion-support.test.ts tests/integration/research-curation/objective-snapshots.test.ts
```

Create the three suites. Exercise focus collision, multiple goals, review coexisting with a goal, reordered clauses, unknown depth, blocked prerequisite, graph cycles, stale profile, duplicate save, transactional rollback, replay after a newer plan and cross-owner reads. Positive definition control must be complete when the sole promise is a definition. Mixing-only, cache-mention-only and three unrelated bugs remain incomplete. Removing a selected atom changes delivery only. Compare hidden goal recall to prevent easier plans. Run common gates. Hand over schema exports, migration number, plan ID recipe, sample private shadow report and unsupported language patterns. Rollback stops new candidate planning and preserves historical snapshots.
