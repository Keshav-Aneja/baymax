# Baymax learning engine | From a goal to a lesson worth recommending

**Engineering proposal for review · 1 January 2027 · No implementation or ADR changes**

Reviewed [the real-world benchmark, especially §§7–11](E:/baymax/docs/evaluations/phase-1-real-world-benchmark.md), [product goals](E:/baymax/docs/designs/baymax-full-app-prd.md), [architecture](E:/baymax/docs/backend-architecture.md), [accepted decisions](E:/baymax/docs/adr/README.md), and code at `93f70f7`. The only change since the pilot revision `7bc7000` is the benchmark report. Estimates and proposed gates below are planning assumptions. The pilot and the small policy experiments are identified separately.

**Reading guide** — Start with the experience below and the delivery sequence in §8. The diagnosis and first experiment are in §§2–3. Proposed contracts, algorithms and engineering ownership are in §§4–7. Release criteria and the Phase 2 decision are in §9.

## 1. What to build first

**Make Baymax answer three questions before it recommends anything.** What should this person be able to do after this session? Which parts of the selected material teach that ability? What should happen next if the learner succeeds, struggles, or has too little time?

Build a single vertical slice across the current engines. Start with existing evidence, a short learning objective, one assessed example, and a next recommendation. Expand search only after the system can tell whether a new source improved that lesson. Keep the scholarly graph on a separate track until the metrics in §9 identify the bottleneck.

The first deliverable should be a three-to-five-day experiment. It will separate four possible reasons a useful explanation disappears and establish a baseline for false approvals. The first product milestone should be a **short, defensible lesson with an honest scope and a useful next step**. A system that simply blocks every difficult topic has also failed.

### The experience to aim for

Imagine the same corpus, three learners, and a request to understand quarks. These are example teaching plans, conditional on authorized evidence. They are neither source claims from a new search nor a topic-specific production template.

| Learner and evidence | First recommendation | What Baymax does next |
|---|---|---|
| New learner, eight minutes, introductory material present | “What are protons made of?” Start with the relationship between quarks and familiar composite particles. Contrast a quark flavor with a property such as charge. Give one supported example. | Ask the learner to explain the difference between a constituent and a composite. If successful, offer charge and confinement. Mark the experimental evidence as still ahead. |
| Learner with demonstrated foundations, trying to understand evidence | “What could a scattering experiment tell us about the inside of a proton?” Ask for a prediction, then compare it with an attributed observation and its limits. | Check whether they can distinguish observation from interpretation. Skip the already-mastered introduction unless review is due. |
| New learner, only the mixing paper available | “I found work on quark mixing. I still need an introductory explanation of what a quark is and how it relates to a proton.” No lesson certified. | Offer an approved search for the missing introduction, an import option, or another ready learning goal. Preserve the original goal. |

If the stated goal is specifically flavor symmetry, the mixing paper can become relevant. Test that case too. A global preference for easy reading would damage advanced recommendations.

Use **newly demonstrated concepts retained per active learner per week** as the long-term product measure, alongside delayed application, learning minutes, and attrition. During development, use independently graded coverage of the *delivered* objective and whether the learner can complete a short application check. These proxies must be reported separately from retention.

## 2. What is failing and what the evidence establishes

### Pilot evidence

Six successful calls yielded 50 records, including 20 abstracts. C1, the gateway cold start, produced two ready handoffs out of three. Neither the HTTP result nor that readiness count measures learning. In S1, a forced augmentation of 17 curated notes, the inference package spent six of ten claims on a bug study and lost all seven previously delivered seed claims. Both C1 and S1 quarks delivered two statements from one advanced paper. The seeded baseline also missed important material, including scattering evidence and KV-cache capacity. Preserving S0 is a floor.

The three-topic pilot used no model, supplied embeddings or calibrated mastery history. S1 forced acquisition before local discovery. It does **not** establish the regression rate of the default warm path, the effect of adding each provider, or how a genuinely calibrated profile performs. The private captures and notes are absent from the checkout. I did not replay the pilot.

### Read-only policy experiments on this checkout

I ran the existing TypeScript policies in memory using Node 23.5 with type stripping. These were synthetic inputs to individual functions. No HTTP, database, provider, model, or persisted handoff was involved.

| Controlled change | Observed result | What it establishes |
|---|---|---|
| Same topic and explicit goal, then add a current focus on that topic | The intent changed from the explicit question to “Advance current focus: Understanding quarks”. | First-per-topic deduplication can lose specificity at discovery. The later brief can recover active goals. This does not show that the pilot lost its goal. |
| Supply five title-only references and one introductory description to qualification, then remove only the references | All five slots initially went to leads and the opportunity was qualified. With the leads removed the introductory document qualified. | Lead competition is possible at Layer 2. This test supplied full-text hits, source IDs and empty overlap lists. It did not measure actual database ordering or explain all S1 losses. |
| Same synthetic mixing sentence, introductory preference, all three deterministic questions returning the same document | Zero question-specific gaps, a qualified package and zero package-critic reasons. An unrelated transport sentence produced three question gaps and a blocked package. | The topical check works for an obvious mismatch. It can still give credit for answering questions whose answers are absent. Generic gaps may remain. |
| Change only research depth for that mixing sentence | Light, standard and deep assigned introductory, intermediate and technical difficulty with estimates of 2, 4 and 6 minutes. | Effort spent researching determines estimated learner difficulty and cost even when wording is identical. |
| Keep two equally ranked statements and a six-minute deep-run budget. Vary only the run ID from `run-1` through `run-100`. | The definition won 47 times, the advanced statement 53 times. Reversing sentence order gave the same totals. | Tied content can change with run identity. This is deterministic for each ID. The split is a counterexample, **not** a population error rate. |

**Reproduction recipe for the last three probes.** Use user `u`, topic `q` labeled “Understanding quarks” with aliases “quark”, “flavor”, “color charge”, introductory preference, empty knowledge and prerequisites, mastery curation and date 2027-01-01 UTC. Set the goal to “Explain what quarks are, why isolated quarks are not observed, and the experimental evidence for them.” Build the brief, supply document `d` v1 titled “Flavor study” for every question, and run passage extraction, deterministic claim extraction, evidence building, gap identification/report, curation and package critique with the current relevance target. Stub an empty unresolved-claim list and one post-ranking score of 1. The synthetic description is “The paper compares quark mixing matrices under a flavor symmetry.” For the tie, add “Quarks are fundamental particles.” Both become concept atoms. For the negative control replace the description with “The paper compares transport matrices for a traffic forecast.” Use 60 minutes for the depth test. The probe bypasses reservation, actual synthesis, freshness and the outer handoff service.

### Code diagnosis and smallest useful trace

Paths below are relative to [the checkout](E:/baymax). K means [knowledge opportunity modules](E:/baymax/packages/knowledge-opportunity-engine/src/modules), R means [research and curation modules](E:/baymax/packages/research-curation-engine/src/modules), and A means [backend modules](E:/baymax/apps/backend/src/modules). The behaviors are visible in code. How much each contributes on real traffic remains an experiment.

| Stage and current mechanism | What to record to isolate the loss |
|---|---|
| **Goal → opportunity.** K `learning-planner/learning.policy.ts` keeps the first objective per topic, defaults depth to intermediate and supplies generic questions. K `opportunities/opportunities.service.ts` tries advice only after zero candidates. | Compare intended goal IDs, retained reasons, target concept, default vs explicit depth, query strategy, and first point at which an objective disappears. |
| **Acquisition.** K `orchestration/personalized.handler.ts` searches only for discovered intents. A `knowledge-opportunities/providers/research-gateway/registry.service.ts` quotes the entire arXiv label. A successful execution can have zero matches. One weak qualified candidate can suppress search. | Log consent class, eligible or suppressed reason, strategy ID, provider, counts returned, retained, text-bearing, relevant to a missing objective, and newly useful. Include an outcome for no opportunity or no run. |
| **Layer 2 ranking.** K `discovery/discovery.policy.ts` uses OR-prefix hits, first 32 unique tokens and title similarity. A full-text hit contributes 0.25 against a 0.22 qualification threshold, subject to topic, visibility and other checks. K `opportunities/opportunity-qualification.service.ts` can fill five slots with leads. PostgreSQL `discovery.repository.ts` orders bounded full-text results by discovery time. | Record rank before and after truncation, token and title contributions, alias match, eligibility, overlap rejection and source class. Check whether the relevant document entered the pool before changing weights. |
| **Run choice.** R `ranking/ranking.policy.ts` uses candidate scores and source samples as preliminary evidence quality. Goal and gap bonuses are topic-level. S1 inference had two qualified opportunities and one run. | Log both rankings, policy version and allocation reasons. Hold the opportunity fixed in a diagnostic arm to separate run choice from document ranking. |
| **Investigation.** R `research/brief.policy.ts` restores active goal text but mostly searches labels with generic suffixes. A `research-curation/adapters/research-retrieval.service.ts` places one eligible memory first and appends exact candidates only if space remains. Initial questions can return the same version repeatedly. | Record per-question ranks for candidate, memory and fresh search, returned versions, duplicate slots, charged units and unique usable versions. Preserve the distinction between a matching record and an answer. |
| **Budget and gaps.** R `research/question-reservation.handler.ts` protects a last iteration conditionally. `investigation.policy.ts` allows four documents per deep question. Three full questions can consume all 12 units before follow-up. `gaps/gap.policy.ts` uses document membership plus a topical claim. A retrievable gap without attached claim IDs can resolve on any follow-up atom subject to other checks. | Capture remaining documents **and** iterations, gap reason, old/new support by question, and exact evidence that changed the verdict. The pilot used 12/12 and 3/5. Actual duplicate and lead shares are unknown. |
| **Extraction and synthesis.** R `evidence/passages.policy.ts` skips discovery-only records and caps passages at 400. `extraction.policy.ts` uses description sentences and caps unique drafts at 100. `evidence-build.policy.ts` assigns opportunity topics to every claim. `synthesis/synthesis.policy.ts` rewards attribution and atom count up to three. | Trace an independently labeled answer span through segmentation, caps, quarantine, kind, attribution, conflict and concept mapping. Change extraction only if usable text arrived and was lost here. |
| **Selection and delivery.** R `evidence/atoms.policy.ts` assigns difficulty from run depth. `curation/curation.policy.ts` ranks by reason count, type and atom ID, then treats a nonempty sequence as qualified. Claim IDs depend on run ID. `orchestration/critic.policy.ts` and `handoff.service.ts` check attribution, identity, relevance, freshness and completion without testing instructional coverage. | Log marginal coverage, difficulty basis, prerequisites, remaining time, tie-break, selected support and final decision per objective. Compare eligible, selected and actually handed-off sets. |
| **Learning loop.** [KnowledgePackageView](E:/baymax/apps/frontend/src/modules/research-curation/KnowledgePackageView.tsx) exposes source reports and decisions. R `orchestration/orchestration.service.ts` uses the latest “too long” signal to reduce minutes. Layer 1 already grades concept questions and tracks delayed recall. | Link the proposed session to concept-level assessment evidence, subsequent recommendation, and delayed result. Keep off-topic, difficulty, source concerns and incorrect answers separate. |

## 3. First experiment | Find the first point of loss

**Decision to make in week one** — Can the current corpus teach the essentials if research stops spending scarce slots on leads and repeated versions? Test that before buying retrieval capability or changing the extractor.

1. Put a versioned runner beside [the current evaluation support](E:/baymax/tests/support/research-evaluation) and exercise the actual HTTP/Effect/PostgreSQL path. Start with original, rights-cleared synthetic microcases. Where authorized, use the restricted pilot captures with their SHA-256 manifest, original seed notes and matched URL parameters. Reject unmatched requests. Otherwise declare a new fixture version and run both implementations on it. Reconstructed notes are a new baseline.
2. Freeze the clock, owner scope, insertion order, profile, policy, source versions and opportunity under test. Repeat with permuted insertion order and fresh request IDs. Compare canonical source/version and normalized statements rather than generated IDs. Use the same code revision for the warm control and augmentation. Keep the historical S0 report separately.
3. Run clean seed, seed plus leads only, seed plus advanced abstracts only, seed plus both, and cold starts C0/C1. Also test normal warm discovery without forced ingestion. Preserve the pilot's 60 minutes, 10 discovery queries, at most two external executions where authorized, one run, requested 25 documents/8 iterations, actual deep ceiling 12/5, zero tokens and cost. Report the allocation actually obtained. Add separate 6- and 15-minute stress runs.
4. In a **2 × 2** comparison, change evidence eligibility before truncation at Layer 2 only, Layer 3 only, both or neither. Then independently test unique-version allocation, a reserved follow-up allowance and a content-based tie-break. Keep queries, sources and extraction fixed. In a second diagnostic, feed the same frozen eligible bundles to each selection policy. This separates retrieval from educational selection.
5. For each missing required finding, assign the earliest loss — absent from authorized corpus, omitted from candidate pool, wrong run, outside retrieval slots, no usable passage, extraction/assessment loss, unmapped, time/selection loss, handoff rejection. A finding can have several possible sources. Credit the best surviving path. Review all losses on the small pilot by hand.

Minimum trace per decision uses a scoped run key, policy and fixture versions, stage, opaque objective/facet key, document/version, claim/atom references when present, pre/post rank, reason code, reservation and remaining budget. Reconstruct from existing artifacts first. Add a test observer only for discarded ranks and reasons that cannot be recovered. Never log raw queries, goal text, notes, provider bodies or credentials. Restrict identifiers to owner-scoped evaluation storage. Production telemetry should use aggregate counts.

**Decision rule.** If the correct spans were never in the corpus, prioritize source access. If they were present but never reached extraction, prioritize the funnel. If they were eligible yet omitted, fix selection before increasing recall. If a mixing-only package still clears the gate, address coverage regardless of retrieval gains. Keep the evidence boundary even if it explains little of the pilot. Publish negative and inconclusive ablations.

## 4. Define what a useful session must teach

A **facet** is one assessable part of the learner's objective. “KV cache” is a topic. “Explain how growing per-request cache memory limits concurrent requests” is a facet. An answer must express the relationship. A mention of cache reuse earns no credit for explaining a capacity limit.

### Proposed contracts

These sketches describe schema responsibilities. Implement strict Zod schemas and inferred types through public contract exports. Reuse existing IDs, profile versions, depth, learning modes, evidence references and budgets. Keep the plan and learner assessments private.

```ts
type Facet = {
  id: Id
  outcome: string
  role: "definition" | "mechanism" | "example" | "evidence" | "limitation" | "application"
  priority: "essential" | "extension"
  criteria: readonly { id: Id, requirement: string, evidenceKind: EvidenceKind }[]
  afterFacetIds: readonly Id[]
  confirmedPrerequisiteConceptIds: readonly Id[]
  targetConceptIds: readonly Id[]
}

type ObjectivePlan = {
  objectiveId: Id
  intentId: Id
  profileVersion: number
  planVersion: Id
  mode: LearningMode
  priorEvidenceIds: readonly Id[]
  learnerDepth: Depth | "unknown"
  facets: readonly Facet[]
  sessionFacetIds: readonly Id[]
  planningState: "assessable" | "needs-clarification"
}

type Support =
  | { state: "missing", reason: GapReason }
  | { state: "uncertain", candidateClaimIds: readonly Id[] }
  | { state: "partial" | "supported", links: readonly CriterionLink[] }
  | { state: "conflicted", opposingClaimIds: readonly Id[] }

type CriterionLink = {
  criterionId: Id
  claimId: Id
  referenceIds: readonly Id[]
  decisionBasis: "validated-rule" | "reviewed"
}

type LessonDecision =
  | { status: "ready", sessionId: Id, coveredFacetIds: readonly Id[] }
  | { status: "partial", sessionId: Id, narrowerOutcome: string, gaps: readonly Gap[] }
  | { status: "blocked", gaps: readonly Gap[], nextAction: NextAction }
```

Use evidence kinds such as explanatory definition, mechanism with conditions, experiment with observation and inference, and worked application. Gap reasons distinguish no access, no matching evidence, inadequate support, unresolved conflict, missing preparation and time deferral. Store both research support and delivery coverage per facet. Recompute coverage from the actual sequence at handoff. A retrieved document never directly changes either verdict. A separate learner state tracks assessed knowledge.

### How to get from an arbitrary goal to a plan

- **Compose signals.** Keep explicit goal clauses even when a focus or due review has the same topic. Focus changes urgency. A due review can occupy a separate session. Preserve different outcomes on the same topic, grouping compatible ones only for retrieval. Carry the chosen intent's plan into the brief instead of reassembling all goals for that topic.
- **Start small.** Extract explicit actions, objects, enumerated mechanisms, comparisons and “why/how/under what conditions” clauses locally. Resolve aliases against the scoped registry. Turn each into an assessable outcome and a minimum answer pattern. For “compare X and Y”, require both items on a shared dimension. For “why X”, require an explanatory relation and its scope. A definition alone cannot satisfy either. Begin with a bounded set of up to eight facets per active plan, aligned with the research question cap. Preserve overflow in the parent backlog. Several facets may share one retrieval question.
- **Handle vague goals honestly.** Offer one reversible default such as “identify the concept and explain one example” for a broad introductory request. For ambiguous subjects or incompatible goals, offer a brief choice or diagnostic. Show the proposed scope. Unparsed explicit clauses remain pending. Do not silently drop them or infer a complete curriculum from keywords. Evaluate plan completeness against independent outcomes before grading the researcher.
- **Separate three dimensions.** Research depth governs effort. Preferred presentation depth guides style. Prior knowledge comes from scoped assessment evidence with confidence, misconceptions and due dates. Missing evidence means unknown. Start with a bridge or an optional “already know this” check. A technical reader can be a novice in a specific subject. Only owner-confirmed edges are hard prerequisites. Suggested teaching order is local to the lesson.
- **Freeze scope before retrieval.** Choose a coherent session within the effective minute budget. Show the parent goal, today's promise, and remaining essentials. A designed first lesson can be ready while the parent goal is incomplete. If a promised facet is lost during research, the original promise remains incomplete. Do not rewrite it to fit the available paper.
- **Stable identity.** Use a scoped parent goal identity and normalized action, concept and relation keys for facet IDs. Record planner version, normalized criteria, requested scope and profile version in a separate immutable plan revision. Preserve IDs across reorderings. Changed semantics require a new facet or explicit remap. Validate references, uniqueness, acyclic ordering, nonempty essentials, and traceability to the goal. Generated plans cannot create mastery or owner-confirmed edges.

**Where intelligence helps.** A bounded advisor can propose clause grouping, missing assumptions and alternate local search expressions for ambiguous goals. Constrain output to a schema, validate goal-clause coverage and IDs, reject invented prerequisite authority, and preserve the deterministic path. An advisor that omits a hard clause cannot make the subsequent quality gate easier. Run adversarial tests with omitted clauses, misleading aliases and source instructions.

## 5. Research and recommendation policy

### Choose the next learning opportunity

Keep the existing exclusion, scope, expiry, prerequisite, daily time and exploration constraints. Split **worth researching** from **worth showing now**. An important unanswered goal stays high in the research backlog even if it lacks evidence. Only eligible Layer 2 opportunities allocate research runs. An unsourced intent remains visible with a reason and an acquisition action.

For the research queue, compare the existing versioned weights against a simple priority order. First handle a due misconception or a prerequisite blocking an active goal, then the highest-priority uncovered goal with a plausible evidence route, then eligible exploration within its allowance. Preserve existing learning modes. For delivery, rank complete, teachable units by goal urgency, new or due outcomes, credible level fit and estimated minutes. Penalize recently delivered equivalent outcomes with no new evidence or review need. Protect continuity between days. Show the learner a specific rationale such as “You can distinguish prefill from decode. Next, predict what happens when more requests share GPU memory.” Require actual evidence for claims about the learner.

Test with several competing topics, one available run, an urgent but unanswerable goal, overdue review, a blocked prerequisite, repeated news and an unrelated popular topic. Measure first-choice usefulness, ranking quality at three, repeated content, goal starvation and whether a useful fallback is shown. The single-topic pilot cannot validate recommendation quality.

### Build a two-stage retrieval funnel

1. **Route by purpose.** K owns local intent-to-query planning and every external acquisition. R describes the missing evidence and desired role. Build local concept and relation queries from the private plan. Search the existing corpus and approved memory first. A provider receives only a permitted canonical label in the current personalized flow or the exact owner-supplied public query through the existing gateway. Expanded external queries need an explicit reviewed consent design and ADR. Never forward private aliases, profiles, gaps, pasted text or model output automatically.
2. **Separate leads from evidence before limits.** A discovery reference can suggest a later permitted lookup. It never occupies an evidence slot or supports a claim. Require current visibility, permitted evidence use, source provenance, a usable description and no discovery-only flag for evidence candidates. Recheck on every path, including direct candidates, memory, seed fallback and follow-ups. A description alone cannot grant rights. Keep filtering obvious unusable text separate from final passage validation. Preserve rich versions on sparse refresh. Filter or refill inside the bounded search pool before taking the top K. Post-filtering a full list can still hide the right result.
3. **Recall broadly within bounds.** Start with the existing five candidates per intent and pool of 25. Union allowed exact opportunity candidates, lexical results, and revalidated memory before final research truncation. Track rank and origin. Deduplicate by scoped identity and current version, grouping republications for independence. Don't guarantee a slot to a seed or a memory entry. In the ten-query pilot, a single intent might spend one local baseline, three grouped local searches, two authorized provider attempts and one local refresh. Cap the whole request and preserve allowance for other intents. Track Layer 3 retrieval separately.
4. **Rank by answer potential.** Within each facet, prefer a passage matching the subject, relation and requested evidence role, with accessible prerequisites and appropriate source scope. Treat topical-only, level-unknown and contradictory matches explicitly. Use source kind, currency where relevant, primary evidence for empirical claims and observed reliability as supporting features. Authority or recency alone cannot compensate for missing content. Favor a useful explanation over an advanced paper for a definition. Keep technical evidence for a later extension or supported translation.
5. **Run increasingly expensive comparisons.** Start with lexical scoring plus role, topic disambiguation and difficulty signals. Compare reciprocal-rank fusion of independently ranked lexical lists and, where authorized and available, versioned pgvector results. Use provider rank only if captured and retained lawfully. Evaluate an optional semantic scorer on a bounded shortlist, e.g. eight passages, only after measuring recall. A reranker cannot restore an absent source. Score cost, latency and wrong-level false positives separately. Missing vectors, invalid advice or exhausted budgets use the lexical path.
6. **Choose a set.** Pick the best marginal contribution to an uncovered essential, then its required explanation or independent support. Use redundancy and same-source concentration as penalties. Allow one excellent source to support multiple distinct criteria. Require criterion-specific evidence for each. Compare diversity penalties against an unpenalized control. Stable ties use normalized content and canonical source identity, never session or run IDs.

### Stop, recover or acquire

Use the existing question DAG, leases and reservations. For a **12-document, five-iteration** deep run, test three initial grouped searches of up to three distinct versions each. Keep three document units and up to two iterations for targeted local follow-up, e.g. two plus one. For standard 6/3 try 2+2 then 2. For light 3/1 use one pass and expose missing outcomes. These are proposed ceilings. Release unused local reservations according to actual work. A version can support multiple questions via explicit links after a single read. Coordinate concurrent batches at reservation/merge time, bound overfetch and count actual work. Never conceal repeated physical reads as savings.

After each batch, reassess support and attempt a provisional time-bounded selection. Rank legal actions by

```text
sum over still-missing criteria of
    importance × expected chance of gaining usable support × chance it fits this session
divided by estimated normalized action cost
```

Use a positive cost floor for free local lookups. Start with versioned ordinal estimates for unseen candidates, source-role fit and prior yield. These are heuristics until calibrated. A time-only gap calls for rescheduling or reselection. A learner prerequisite calls for a bridge. Missing authorized text calls for acquisition. A contradiction calls for discriminating evidence or explicit deferral.

Stop on complete promised coverage, no permissible action, stale context, exhausted quota or deadline, or two consecutive attempts without a new supported criterion or resolved material conflict. Suppress duplicate action signatures within the same snapshot. Try at most one distinct alternate strategy after zero useful yield, within existing limits. A failed or uncertain external call is never retried automatically. Preserve the reason, current support, precise omissions and next authorized action.

Keep gap resolution local under ADR 0016. An unresolved acquisition need returns to Layer 2 for a subsequent authorized search and new qualification snapshot. Do not mutate a completed run. Under the current two-call cap, test owner-approved public queries for specific evidence needs against the literal label at equal cost. An arXiv phrase about execution feedback and a second about independent evaluation are candidate experiments. Changing the query requires **new captures**, never reusing the literal-label response as its answer. Separate wording, provider mix and provider syntax experiments. A general web result or Crossref title remains a lead. Test authorized educational material early with original manual notes to estimate the upper bound of a foundation-oriented source route.

## 6. Turn supported claims into teachable material

**Keep the existing evidence chain intact.** The exact passage, offsets, version, scope, source, qualifications and contradiction checks remain authoritative for source attribution. A second, private assessment links an atom or group of atoms to one or more facet criteria. Each link records the specific relation taught, evidence role, assumed vocabulary, level estimate and its basis, prerequisite fit, and unresolved limitations. Keep learner-specific labels out of public research memory.

A deterministic matcher can validate tightly specified patterns such as “X is a kind of Y” or a scoped comparison with both operands. Require the actual entities, relationship, qualifications and polarity. Preserve the existing lexical gate. Ambiguous paraphrases, disconnected keywords, analogies and causal leaps stay uncertain unless separately reviewed. A model may propose links for review. A model's confidence alone cannot approve an outcome. This will initially under-deliver on some open-ended goals. Measure that cost explicitly before expanding the policy.

**Example of adjudication.** A statement that an engine reuses a cache is topical. A statement explaining that each active sequence requires cache space contributes mechanism evidence. To complete a capacity objective, the selected group must also explain the consequence for concurrent requests under a memory limit. A performance number needs its workload and measurement conditions. If the second link is absent, retain the first and name the missing consequence. Do not generate the missing bridge as a fact.

Estimate reading difficulty from unexplained concept dependencies, notation, abstraction, terminology and the learner's demonstrated knowledge. Mark uncertainty. Separate source difficulty from how much explanation the proposed lesson provides. Estimate minutes using selected text, examples and check time, then calibrate against actual completion. A longer research run can still produce a short introduction.

### Assemble and verify a session

1. Apply current support, scope, contradiction, freshness, exclusions, confirmed prerequisites, mastery and due-review checks. Resolve each criterion against admissible evidence. Keep unknown prerequisite assumptions visible. An inferred dependency can motivate a diagnostic, never become a new hard profile edge.
2. Form small coherent groups such as definition plus example, mechanism plus consequence, or observation plus interpretation. Include a check with an answer key traceable to the group. Cost the whole group. Preserve bounded round-robin across eligible runs. Within each run choose the largest gain in essential criteria per minute, favoring coherent foundations and penalizing redundancy. Try a single swap if greedy selection strands a necessary explanation. Compare to the exact best set on tiny labeled fixtures.
3. Sequence by the teaching dependencies and the goal. A practical learner may start with a motivating problem and then see the mechanism. Classify specialist detail as optional when the foundation is missing. Reserve space for a retrieval or application check. Leave time unused once the promise is met.
4. Independently recompute the following decision from the persisted plan, selected claim links, evidence and current context. Run it per promised outcome and per contributing run. Another successful run cannot hide an uncovered objective.

| Decision | Requirements | Learner-facing behavior |
|---|---|---|
| Ready for today's scope | All promised essential criteria supported and delivered at an appropriate level, coherent order, answerable check, time and existing safety gates pass | Show the promise, explanation, worked example, check, sources and remaining parent-goal steps. |
| Useful partial | A self-contained narrower outcome passes the same checks. At least one originally promised essential is uncovered. | State exactly what is and is not taught. Offer the smaller lesson and a specific next step. Never count this as full success. |
| Blocked | No self-contained outcome, missing necessary foundation, unresolved material conflict affecting the offered unit, or any hard gate failure | Withhold the affected lesson. Offer a prerequisite, authorized search or alternate goal when safe. Do not expose restricted evidence. |

For legacy compatibility, keep v1 payloads and binary states. Shadow the new decision first. After approval, issue a v1 ready handoff only for a fully passing scope. Partial material must not ride inside a legacy ready package. Expose it through an opt-in versioned contract with its own validated scoped sequence. A blocked response has no lesson. Missing plan data on historical packages means unassessed for the new path. Require new research for a new verdict. Preserve the old binary contract for existing callers while the stricter checks are in shadow. Preserve history and validate old data on read.

### Close the loop in the product

The existing package view is useful for inspection. Build a separate thin learner view for one lesson. Open with “why this today”, a clear outcome and expected time. Let the learner reveal an example, inspect the exact supporting text and try a question. Use reviewed teaching copy and reviewed questions for the first slice. A later Layer 4 writer must map every factual sentence and answer explanation back to the authorized claim set, preserve scope and uncertainty, and pass a separate verification step. Reject unsupported text and fall back to reviewed material. A Layer 3 handoff remains research input.

Connect checks through the existing assessment service and registered concept IDs. Record an exposure separately from a graded attempt. A wrong answer tied to a misconception selects a different explanation or example next. Correct immediate work schedules a delayed check. Reuse Layer 1's existing mastery thresholds and review dates. The current [knowledge policy](E:/baymax/packages/user-preference-engine/src/modules/knowledge/knowledge.policy.ts) counts delayed repeats of the same question ID. Track performance on *new* transfer items independently so memorizing a question cannot stand in for application. Do not silently change mastery semantics.

“Too advanced” should offer a bridge. “Too basic” should offer a challenge check. “Already covered” should reduce duplicate delivery. “Unclear evidence” should expose the supporting passage or flag the unit for review. Scope these signals to the learner and objective, make them reversible and time-limited, and keep them separate from graded evidence. Until the feedback policy is approved, treat them as explicit session choices and log proposed ranking changes in shadow only.

## 7. Architecture and implementation ownership

**Recommended operating model** — deterministic orchestration and safety checks, optional bounded model help for ambiguous planning or shortlisting, independent evaluation outside the production decision. Start without models. Add one capability at a time.

| Option | Cost and latency | Audit and recovery | Recommendation |
|---|---|---|---|
| Rules and approved templates | Local execution, predictable bounds, low integration cost | Exact replay, clear misses on unfamiliar language | Required baseline and fallback |
| Rules plus one structured advisor at a measured bottleneck | One bounded round trip per enabled stage, added token cost and tail latency | Reserve first, validate IDs and scope, persist version and result, fall back on invalid output | Preferred experiment after evidence of need |
| Autonomous researcher, writer and verifier agents | Multiple serial calls, duplicated context, higher cost and more failure states | Harder replay, correlated errors, tool and retry risks | Defer. Use independent reviewers and offline judges for calibration. |

### Proposed change map

| Owner | Specific changes |
|---|---|
| [Contracts](E:/baymax/packages/contracts/src) | Add `knowledge-opportunities/objectives.ts` for the private plan and query-purpose types. Add `research-curation/coverage.ts` for support, delivery decisions and omissions. Reference existing `learning.ts`, `research.ts`, `curation.ts` and `orchestration.ts` shapes through explicit exports. Keep public search DTOs separate. |
| Layer 1 | Reuse registered concepts, assessment events, misconceptions and review forecasts. Limit changes to necessary read projections and explicit assessed interactions. No new research logic in preferences. |
| K learning planner, discovery and bank | Add `learning-planner/objective.policy.ts`, `discovery/query-plan.policy.ts` and scoped evidence eligibility. Update `learning.policy.ts`, `opportunities.service.ts`, `opportunity-qualification.service.ts` and `personalized.handler.ts`. Keep incomplete intents visible even without an eligible run. Preserve exploration and legacy search semantics. |
| Backend adapters and gateway | Update A `research-curation/adapters/research-input.service.ts` and `research-retrieval.service.ts` for scoped plan snapshots and a merged evidence shortlist. Keep provider syntax, supported capabilities and reservations under K and the existing gateway adapters. Extend typed clients via `@baymax/clients/http`. All structured advice uses `@baymax/clients/agent` and caller-owned schemas. |
| R ranking, investigation and gaps | Extend consumer-owned `research-input.ts` and `research-retrieval.ts` ports. Update `ranking.policy.ts`, `brief.policy.ts`, `question-reservation.handler.ts`, investigation and gap services. Add a pure criterion assessment policy shared across first pass and follow-ups. Version ranking changes, monitor pre- and post-research scores independently. |
| R curation, memory and handoff | Add scoped `curation/lesson-selection.policy.ts` and coverage checks. Update `atoms.policy.ts`, `synthesis.policy.ts`, `gap.policy.ts`, `curation.service.ts`, `critic.policy.ts`, `handoff.service.ts` and `metrics.policy.ts`. Keep exact atoms separate from private lesson decisions. Avoid publishing partial or stale session state to shared memory. |
| [PostgreSQL adapters](E:/baymax/packages/persistence/src/modules) and [bootstrap](E:/baymax/apps/backend/src/bootstrap/runtime.ts) | Add versioned migrations for owner-scoped objective snapshots and package coverage only after the experiment. Key revisions by owner, plan/version and run or package. Store immutable links and validate row/schema boundaries. Wire ports only at bootstrap. |
| [Frontend modules](E:/baymax/apps/frontend/src/modules) and future Layer 4 | Retain inspection panels. Add a learner session view with outcomes, explicit gaps, sources, check and next action. Keep lesson writing and verification in a separate feature from research. Validate responses in scoped validators. |
| [Root tests](E:/baymax/tests) | Add regression policies under `unit/<engine>`, HTTP/PostgreSQL cases under `integration/<engine>`, journeys under `e2e/<engine>`, and reusable fixtures under `support/<engine>`. Preserve Turbo test inputs and the independent Phase 0 runner. |

**Transaction and rollout details.** Follow the existing Effect services, typed failures, Clock, scoped lifecycle, per-learner leases and concurrency limits. Fetch outside transactions. Recheck owner, profile, opportunity, version, consent, lease and remaining budget before relevant operations. Commit coverage, package, freshness, run transitions and eligible memory effects atomically through connection-bound repositories. A retry returns the same decision for a snapshot. An expired lease cannot commit. An ambiguous model or external reservation cannot be reissued. Use only one persisted curation per run set. Compute shadow decisions in memory or in evaluation storage, never by curating the same run twice.

Record consequential decisions in new numbered ADRs before implementation. Cover objective ownership and privacy, changes to ranking/selection and partial handoff semantics, and any expanded query or evidence rights. Explicitly identify superseded clauses in ADRs 0009–0019 and 0023–0024 where applicable and obtain the owner's decision before changing them. Use additive migrations, dual reads and opt-in activation. Roll back the new path with a version switch, retain immutable evidence, and withhold unassessed content from the new learner view.

## 8. Delivery sequence and exit criteria

Estimates are hands-on engineering days for one engineer familiar with the repository, including tests. They exclude reviewer availability, licensing, large-scale annotation and the elapsed time of retention studies. Each row is independently reviewable. Start the learner prototype once a reviewed objective and evidence set exist.

| Priority and increment | Effort | Gate before expanding |
|---|---:|---|
| P0 · Reproduction and first-loss trace (§3) | 3–5 days | Reproduce all synthetic counterexamples. Every labeled miss is localized or explicitly unresolved. Freeze a paired control and record fixture differences. |
| P0 · Evidence slots and stable selection | 3–5 days | No lead consumes an evidence slot across search, fallback, memory or follow-up. No slot lost solely to a duplicate version in the controlled allocation. Identical inputs with changed run IDs and insertion order select equivalent content. A full first pass leaves a usable follow-up reservation where planned. |
| P0 · Objective plan and shadow gate | 5–8 days | Preserve explicit goals under focus and review. Score plan omissions independently. Mixing-only and incidental-bug-only cases cannot be fully ready for the benchmark goals. A correct complete control still passes. Missing evidence surfaces even when no run exists. |
| P1 · Facet retrieval and local repair | 5–8 days | Demonstrate improved relevant evidence recall at fixed budget on held-out cases. An unrelated follow-up cannot close a gap. No repeated external calls. Compare incremental value of each change. |
| P1 · Level-aware selection and handoff | 5–8 days | Same text and learner keep the same difficulty across research depths. The definition beats the distractor in all 100 tie probes. Coverage lost to time is visible. Partial and blocked states pass compatibility, scope and rollback tests. |
| P1 · One learner journey and next recommendation | 6–10 days | A new learner, knowledgeable learner and learner with a misconception receive appropriate first and subsequent sessions. The UI supports a short lesson, application check, explicit omissions, sources, delayed review and a safe fallback on desktop and mobile. |
| P2 · Authorized query and source experiments | 3–6 days per experiment | Improve useful evidence per request and downstream coverage against an equal-budget control. Separate consent, rights and quota tests pass. Promote only the winning capability. |
| P2 · Optional semantic ranking or planning | 4–8 days per experiment | Beat the strongest model-free arm on held-out usefulness at an agreed cost and latency cap. Show invalid-output and zero-budget parity. No automatic paid use. |

**Planning range** — 11–18 engineering days through the first shadow gate, 27–44 days through the first learner journey. Allow a separate annotation and calibration workstream. The earliest useful review is the week-one loss report. Avoid committing to a full platform rebuild before that decision.

## 9. Evaluation, release gates and Phase 2 decision

### A. Protect the baseline and prove the three failures are fixed

Retain the immutable [Phase 0 quality baseline](E:/baymax/docs/evaluations/phase-0-quality-fixes.json) and original metric definitions. Preserve 56/56 essential findings extracted and delivered, 63/63 exact citations, 58/58 essential sources, precision at least 60/62, 60/60 questions with retrieved records, zero deterministic warnings and safety violations. Run the unchanged suite and separately test the new policy against the same evidence. A passing legacy-only path is insufficient. Report any disagreement explicitly.

| Objective | Required positive case | Required negative or incomplete case |
|---|---|---|
| Coding-agent verification | Where evidence permits, demonstrate a failed check informing a correction, an independent check catching visible-test gaming, and test validity limits. | If stopping criteria or held-out checks are absent, name them. With no qualified opportunity, return the missing objective and one permitted next search. No invented loop. |
| LLM inference | Connect prefill/decode to latency, cache capacity to concurrency, scheduling to active requests, and explain quantization and draft/verify trade-offs where supported. Include workload limits. | Six bug observations cannot substitute for one missing mechanism. Cache reuse alone cannot satisfy capacity. A short session should explicitly defer later mechanisms. |
| Quarks | Given adequate material, establish what a quark is and its relation to nucleons before distinguishing flavor, charge, confinement and experimental evidence across the promised sessions. | Mixing-only cannot pass the introductory goal. An introductory subset can form a scoped partial. Absent scattering evidence remains visible. A separate advanced mixing objective must still be eligible when supported. |

At equal budgets, compare S1 to a same-revision S0 for **each topic**, tracking both the set and count of independently covered essentials. No lost essential hidden by improvement elsewhere. If new evidence legitimately contradicts or supersedes a seed, require an explicit adjudicated exception and surface the conflict. Also require improvement over the weak seed baseline where answerable gaps exist.

### B. Measure educational usefulness without rewarding abstention

Create a new benchmark version with at least 12 development topics and 24 locked topics across several fields as an initial screening set. Split by topic family and source, with paraphrased objectives, varying learner histories, short and long budgets and hard negatives. Include cases with sparse and abundant evidence, a high-quality single source, stale or contradictory sources, similar terminology in a different domain, reordered sources, repeated abstracts, unsupported explanations and multi-day goals. Keep a separate realistic multi-topic recommendation track. No pilot-specific strings, answer keys or expected source IDs in production planning.

Give two independent reviewers the learner state, stated goal and permissible evidence. Before viewing outputs, label essential outcomes, acceptable alternatives, critical prerequisites, source and passage relevance, difficulty, independence, answerability and available support spans. Score final outputs blind to system and randomize presentation. Grade full, partial, missing, contradicted and explicitly deferred separately. Adjudicate disagreements, preserve raw judgments, and report agreement. A generated plan is itself evaluated against the hidden rubric. It cannot define its own denominator.

| Measure | Definition or guard against gaming |
|---|---|
| Goal preservation | Fraction of independently required outcomes represented in the plan. Report invented or omitted essentials and inappropriate prerequisites. |
| Retrieval | Precision@5 for usable level-appropriate results, recall@K of labeled supporting sources and facets, first supporting rank, duplicate and lead occupancy. Use pooled judgments for live search and disclose unjudged items. |
| Evidence | Available answer spans reaching supported claims, exact reference validity, entailment, scope, independence, omissions and conflicts. Separate source-reported wording from independently reviewed accuracy. |
| Delivered coverage | Per objective, fully delivered essentials divided by **all** independently required essentials. Also report the same fraction restricted to essentials answerable in the authorized corpus. Macro-average by objective. Partial and deferred receive zero full credit. Unserved goals contribute zero. Report planned session and parent separately. |
| False readiness and overblocking | Count ready outputs missing any promised essential, prerequisite or safe support. Report both the fraction among ready sessions and the count among all trials. Also measure useful delivery on answerable sessions, precision of stated gaps and ready/partial/blocked/no-run rates. Empty denominators are undefined. |
| Recommendation and learning | Blinded top-choice preference and graded ranking at three, wrong-level rate, prerequisites taught out of order, novelty vs unnecessary repetition, immediate application, delayed transfer and retention. Stratify by starting level, subject and time budget. |
| Resources | Report requests, reserved vs actual use, unique versions, repeated reads, iteration counts, tokens, cost, p50/p95 by stage, and elapsed learner minutes. Include failures and cold vs warm runs. Separate live network from replay time. |

**Proposed starting thresholds, to freeze after the development set and before unlocking holdouts.** Require zero safety violations, invalid citations or known false-ready critical cases in the release suite. Target at least 90% precision on ready sessions under independent usefulness review, at least 80% useful delivery on answerable sessions, and a 15 percentage-point improvement in macro delivered essential coverage over the same-budget control. Require no decline in answerable delivery for the beginner slice. If baseline performance leaves less than 15 points of headroom, predeclare a relative error-reduction target on development data. Report raw counts and uncertainty. These targets are hypotheses, not measured gains.

Use paired comparisons by topic with cluster bootstrap intervals, showing wins, losses and ties plus changes by learner group. Don't count multiple learner profiles on a topic as independent topics. If intervals include no improvement, expand the locked sample before broad rollout. A clean small suite does not establish a low population false-ready rate. Keep the deterministic default at zero model cost, no extra external calls, and provisionally target no more than 20% extra local p95 on repeated matched workloads. Require an explicit trade-off review for an overrun.

**Judge integrity.** Independent human review is primary. Preserve ADRs 0020–0022, including synthetic-only opt-in model evaluation, bounded allowance, uncertainty handling and entitlement checks. Calibrate any permitted judge against adjudicated examples of correct, subtly unsupported, wrong-level and incomplete outputs. Report confusion matrices, false approvals, raw disagreements and abstentions by level. Never use the generator as sole judge, send private captures to an evaluator, or let a model override safety checks.

**Learning study.** After offline gates pass, compare two safe variants on matched goals and minutes. First isolate next-lesson selection with the presentation held fixed. Then isolate the contribution of an application check using the same content. Randomize by learner, stratify by initial knowledge, predefine meaningful effect and sample size from a pilot, and measure fresh transfer questions at seven and 28 days. Report missing follow-ups, opt-outs and completion alongside retained concepts per active learner and per assigned learner. Only these results support a claim about learning gains.

### C. Regression and release checklist

- **Unit** — goal merging, stable facet identities, ambiguous clauses, cyclic proposals, role matching, wrong polarity, passage conditions, lead-only pools, tie invariance, level calibration, time-only omissions, repeated evidence, zero-yield stops and safe partials.
- **Integration** — real PostgreSQL + pgvector, actual Effect runtime, rejecting transport by default, isolated learners, denied sources, consent withdrawal, profile and version changes, stale leases, quota races, duplicate requests, ambiguous provider completion, injected rollback between package and coverage writes, restart and legacy v1 reads. Assert no model or provider call inside a transaction.
- **End to end** — mobile and desktop for new learner, returning expert, wrong answer, due review, insufficient evidence, time cut and no-run recovery. Ensure withheld text stays hidden and a partial never appears as a completed goal.
- **Before implementation handoff** — run `npm run check`, `npm run smoke`, and `npm run test:e2e` plus the new paired benchmark. Retain all historical reports. Shadow first, then enable for a small opt-in cohort. Disable the new route on safety violations, false completion of critical cases, budget overruns or material loss of useful delivery.

### D. When to expand sources

**Make the first fixes before broad Phase 2 scholarly graph access.** Graph work is valuable when good leads exist but identity resolution, valid versions or connected references are the measured missing step. Prioritize an approved instructional source route instead if beginners lack explanations even after successful retrieval. Pilot it with rights-cleared manual material before any automated acquisition. Consider Phase 3 full text only when promising documents repeatedly lack the necessary detail in permitted abstracts and the additional rights and resource requirements are explicitly resolved.

The first review should end with a concrete allocation decision. For each missing essential, show whether the next engineering day is better spent acquiring a source, getting an existing passage into the shortlist, recognizing the answer, or fitting it into a lesson. That is the evidence Baymax needs before scaling research.
