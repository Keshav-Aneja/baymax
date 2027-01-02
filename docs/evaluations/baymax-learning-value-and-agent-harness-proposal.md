# Baymax: Learning-value diagnosis, benchmark review and the next research-agent runtime

**Date:** 2027-01-02  
**Status:** Engineering and product assessment; proposed next development plan, not an approved implementation or ADR.  
**Reviewed baseline:** Research Toolkit phases 0–7 and the eight learning-engine work orders; the cumulative implementation was evaluated at [`cc7a9c1`](https://github.com/Keshav-Aneja/baymax/commit/cc7a9c18c5160924a3d81ed66890efea2ccb2368), merged into main. The independent model evaluation completed in [GitHub Actions run #5](https://github.com/Keshav-Aneja/baymax/actions/runs/53259817438).  
**Purpose:** Consolidate the results, current problems, honest assessment of learner value, and a technical proposal for a bounded adaptive agent harness. Use this document as the starting point for an independent architecture review.

The [curriculum implementation work orders](../designs/learning-curriculum/README.md) carry the follow-up design. They start with curriculum planning and a reviewed learner experience.

## 1. Executive conclusion

Baymax is becoming a strong **evidence-aware research infrastructure**, but it is not yet a great autonomous personal teacher. Its central product objective is useful new understanding per minute, not the number of articles discovered, claims extracted, tool calls made, or agents deployed.

My provisional rating:

- **Research infrastructure: 8/10.** Modular Effect architecture, typed boundaries, versioned evidence and source provenance, budget enforcement, persistent research memory, and a credible evaluation foundation.
- **Actual learning value of the best demonstrated research-to-learning path: approximately 6/10.** It supplies relevant, supported knowledge in some situations, but it regularly leaves essential concepts unexplained and lacks evidence of pedagogical quality or long-term understanding. This is an engineering/product judgment, **not a measured six-out-of-ten learner score**. The default learner experience and actual effectiveness have not been validated at scale.

The most persuasive result is that all three independently judged full-text research outputs were source-supported and relevant, yet **none was judged a clearly explained learning experience**. Two explanations were thin, and clarity of the third was uncertain. Further, the frozen technical benchmark still delivers only 69/119 required outcomes (61.07% macro; 58.0% pooled). The better research route and larger toolbox have not automatically solved this.

**Recommendation:** Do not keep adding source connectors or parallel agents in isolation. Build a bounded, stateful research-agent runtime that can plan, explore, inspect results, ask targeted questions, perform safe computational experiments, revise its approach, and stop appropriately. Pair it with an equally deliberate instructional synthesis and independent critique stage. Start by proving the benefit of a single adaptive agent and better context, then introduce parallel specialist agents only when evidence shows that parallelism improves quality or time-to-result at an acceptable cost.

## 2. What has actually been implemented?

Baymax is a Turborepo with a Fastify backend, React frontend, PostgreSQL + pgvector, Effect services and typed Zod contracts. The backend is modular: the user-preference engine, knowledge-opportunity engine, research-curation engine, learning-session engine, persistence and shared clients have distinct responsibilities.

### 2.1 Current research execution model

The current system is **not just a chat completion loop**, but it is also **not yet a general adaptive agent execution harness**.

```mermaid
flowchart LR
    A[Learner profile and goals] --> B[Opportunity discovery and ranking]
    B --> C[Typed routing plan and reserved provider calls]
    C --> D[Search, scholarly metadata, emerging signals, permitted full text]
    D --> E[Investigation and targeted retrieval]
    E --> F[Evidence extraction and claim verification]
    F --> G[Gap resolution and synthesis]
    G --> H[Curator and reviewed lesson handoff]
    H --> I[Learning session and assessment]
    I --> A
    J[Optional structured model calls] -.-> B
    J -.-> E
    J -.-> F
    J -.-> G
```

Capabilities already present:

- Learner intelligence, preferences, goals, profile versions, assessment evidence and scoped memory.
- External search, scholarly graph discovery, open-access location discovery, permitted full-text parsing, engineering/emerging source discovery and canonical source lineage.
- Deterministic objective classification and capability-based routing; immutable plans with explicit approval, provider budgets, fallback and execution history.
- Bounded concurrency already exists in the routing service (maximum two concurrently claimed steps). That is concurrency across **preplanned tools**, not an autonomous multi-agent research team.
- Research run leases, targeted evidence retrieval, claim extraction, evidence assessment, gap resolution, synthesis and a conservative handoff gate.
- Optional structured model adapters through the shared Effect AgentClient: preference interpretation, query advice, research planning, extraction, synthesis advice and advanced verification, when explicitly configured and permitted.
- Revision-aware, source-scoped verification cache and research memory, vector-backed candidate retrieval, tool-yield history and reviewed learning sessions.

The existing composition root defaults to the legacy treatment when no treatment is selected. The stronger benchmark uses the phase06-shadow research path. New provider integrations are authorization/configuration gated; merging code is not equivalent to enabling every provider or turning on a reviewed learner session in production.

Relevant implementation references: [backend architecture](../backend-architecture.md), [bootstrap runtime](../../apps/backend/src/bootstrap/runtime.ts), [routing service](../../packages/knowledge-opportunity-engine/src/modules/tool-intelligence/routing.service.ts), [evidence service](../../packages/research-curation-engine/src/modules/evidence/evidence.service.ts), [ADR index](../adr/README.md).

### 2.2 What is still missing from an agent harness?

A dynamically revised task graph, adaptive tool selection driven by intermediate observations, a persistent shared investigation workspace, deliberate role-specific context, an isolated script/experiment environment, a research lead that reasons about sufficiency and tradeoffs, and an independent instructional quality critic that evaluates the complete lesson rather than isolated attributed claims.

We should extend the existing tools, services and policy layer, not replace them with an unbounded model-orchestrated execution loop. Model proposals should be actionable only when the application validates the operation, source rights, owner scope, budget and expected state.

## 3. Results to date: keep the denominators separate

There are four different classes of evidence: controlled synthetic tests, archived real search responses replayed through the system, independent live model judgments of synthetic outputs, and actual user outcomes. The first three now exist. The last does not. None of the metrics below may be summed into an overall percentage improvement in learning.

### 3.1 Eight learning-engine work orders

| Work order                       | Required technical outcomes | Macro coverage | Main result                                                                |
| -------------------------------- | --------------------------: | -------------: | -------------------------------------------------------------------------- |
| 01 — measurement                 |                      35/119 |         32.62% | Frozen baseline and decision traces                                        |
| 02 — evidence capacity           |                      63/119 |         57.50% | Exclude metadata-only evidence slots; account for unique evidence capacity |
| 03 — objectives                  |                      63/119 |         57.50% | Immutable criteria and loss diagnostics                                    |
| 04 — targeted retrieval          |                      69/119 |         61.07% | Targeted groups and bounded evidence repair                                |
| 05 — reviewed lesson gate        |                      69/119 |         61.07% | Separate technical research readiness from learner-ready content           |
| 06 — learner journey             |                      69/119 |         61.07% | Reviewed sessions, assessments and idempotent progression                  |
| 07 — acquisition experiment      |                      69/119 |         61.07% | Offline acquisition ablations; no default activation                       |
| 08 — semantic advisor experiment |                      69/119 |         61.07% | Bounded experiments; no additional essential outcome on the frozen suite   |

The strongest demonstrated technical path gains 34 required outcomes with zero originally delivered outcomes lost. Macro coverage improves by **28.45 percentage points**. Initial evidence-candidate slots decrease from 306 to 201; metadata-only initial slots from 140 to 0; repeated slots from 190 to 90. Valid exact citations increase from 61/61 to 116/116. Document units used decrease from 306/312 reserved to 113/276 reserved. These are capacity and provenance measurements, not evidence of human learning or model cost savings.

The active-reviewed-material empty control blocks 23 technically ready trials rather than incorrectly serving unreviewed lessons (five other trials had no opportunity); this is an important safety result, not 23 successful lessons. A reviewed synthetic queue lesson exercised the actual user journey, but human retention, transfer and usefulness are unmeasured.

Of the 50 missed outcomes in the final frozen matrix, **39 (78%) had no permitted supporting text**, nine were lost at retrieval and two at selection. This is strong evidence that prompt quality alone cannot recover all knowledge gaps.

Performance must also be treated honestly: one isolated same-code paired historical measurement reported legacy p50/p95 1,110.5/1,407 ms and candidate 1,219/2,297 ms (p95 +63.3%). This was a single local measurement, not a production SLA. Increasing reasoning depth and parallelism may worsen tail latency.

Source: [eight-work-order final report](learning-engine-final-report.md).

### 3.2 Research Toolkit phases 0–7

| Phase                                  | Verified result                                                                                                                                                                                                                                                                  | What it does and does not prove                                                                                     |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| 0 — measurement and quality fixes      | 56/56 essential findings, 63/63 exact citations, 58/58 recall, 60/62 retrieval precision, 60/60 questions across 20 fixed cases; zero safety/quality violations on the fixed regression.                                                                                         | Engine works on curated synthetic evidence; not cold-web research or human learning.                                |
| 1 — research gateway                   | Real Crossref/arXiv response capture and application replay: cold technically-ready packages 0/3 → 2/3. Legacy cold had 60 metadata records, gateway had 50 records including 20 abstracts. The augmented stress arm initially displaced good content (23 → 14 selected claims). | Real acquisition exposed query and level-selection weaknesses. More documents or claims can reduce useful learning. |
| 2 — scholarly graph                    | 3 → 6 predeclared relevant citation identities at nine calls per arm; no additional authorized full text.                                                                                                                                                                        | Synthetic citation traversal is effective; not a live provider relevance gain.                                      |
| 3 — authorized full-text extraction    | 0/9 → 8/9 essential findings delivered across three synthetic topics; 2/3 verification, 3/3 inference, 3/3 quarks, with one additional authorized document read per topic.                                                                                                       | Strong mechanism-level evidence that text availability matters; not a broad live-source or human-learning study.    |
| 4 — engineering and emerging sources   | 3 → 6 distinct relevant synthetic resources, same nine calls per arm, with distinct discovery origins and no new source-evidence text.                                                                                                                                           | Better source breadth and lineage; a repost is not independent corroboration.                                       |
| 5 — objective-based capability routing | 4 → 6 relevant synthetic sources at the same six requests (+50%); AI verification 2 → 2, inference 1 → 2, quarks 1 → 2. Candidate evidence text 0 → 1.                                                                                                                           | Correct tool matching can improve yield. Do not generalize this controlled effect to the internet.                  |
| 6 — advanced verification and memory   | Relationship decisions 3/6 → 6/6 with purpose-written semantic responses; real backend with mock model client supported 2/4 → 4/4 source relationships; repeat comparisons 2 → 0; exact cached source rights rechecked.                                                          | Grounding-policy and cache behavior, not real-model accuracy. No arbitrary claim is promoted from metadata.         |
| 7 — evaluation, routing and safety     | 100-task labeled capability coverage 114/165 → 165/165 (69.09% → 100%); complete plans 64/100 → 100/100. Held-out 29/36 → 36/36. Compared with fixed-reference 125/165, improvement is +24.24 pp.                                                                                | Planner selects desired capabilities on engineered task labels. Not a 100% research or learning-quality claim.      |

Phase 7 spends 183 planned calls on the same 100 objectives versus an overly sparse 154 before tuning and 200 fixed reference calls; the gain is partly a sensible increase in exploration relative to the previous policy. Its database origin lookup for a 50-resource set decreased from 50 queries to one (98% fewer round trips, identical results). The production dependency audit reported zero known advisories after patching the Zod memory-exhaustion vulnerability; this is not a blanket security guarantee.

Phase 5/6/7 pass 241/249/254 tests respectively; hosted CI passed for the tested cumulative code. The 28-case frozen technical regression is exactly unchanged throughout these phases: 69/119 delivered, 61.07% macro, 116/116 valid citations, 113 charged versions. The earlier nine archived replay arms also retain their outcomes. **Do not mistake a capability gain for a measured default learning improvement.**

Sources: [Phase 0](README.md), [Phase 1 real-source benchmark](phase-1-real-world-benchmark.md), [Phase 2](research-toolkit-phase-2-report.md), [Phase 3](research-toolkit-phase-3-report.md), [Phase 4](research-toolkit-phase-4-report.md), [Phase 5–7 consolidated report](research-toolkit-final-report.md), [100-task detailed comparison](research-toolkit-phase-7-routing-comparison.json).

### 3.3 Independent live model judgment: Jan 2

The final candidate was promoted to main and the authorized OpenCode Go judge `jev-1.16` evaluated 22 blinded holdout plans against the fixed GitHub + OpenAlex reference at the same maximum two-call budget. It did not see desired capability labels. A judgment below probability 0.65 was recorded as uncertain.

| Objective    | Tuned preferred | Fixed preferred | Tie | Uncertain |
| ------------ | --------------: | --------------: | --: | --------: |
| Engineering  |               4 |               0 |   0 |         2 |
| Academic     |               5 |               0 |   0 |         0 |
| Emerging     |               0 |               1 |   0 |         2 |
| Verification |               0 |               0 |   2 |         1 |
| Foundational |               2 |               0 |   0 |         1 |
| Cross-domain |               0 |               0 |   2 |         0 |
| Total        |              11 |               1 |   4 |         6 |

The tuned planner won **11/22 total** and **11/12 decisive preferences**; neither the four ties nor six abstentions are wins. The emerging class is especially weak: two uncertain and one fixed-route preference. The live model did **not** independently certify all 100 synthetic labels, nor did it evaluate actual internet search quality.

The same live judge compared three paired full-text module fixtures:

| Topic                            | Metadata-only        | Full-text coverage | Source support | Relevance | Clarity   |
| -------------------------------- | -------------------- | ------------------ | -------------- | --------- | --------- |
| Closing the AI verification loop | No material / missed | Partial            | Supported      | Relevant  | Thin      |
| Inference engineering            | No material / missed | Satisfied          | Supported      | Relevant  | Uncertain |
| Quarks                           | No material / missed | Satisfied          | Supported      | Relevant  | Thin      |

All three full-text outputs were relevant and citation-supported. Two had complete coverage of their **narrow fixture objectives**; verification had partial coverage. No one got a clear-explanation verdict. The crucial deficiency is educational depth, not a complete absence of research capability.

Usage: **11 live Go calls**, 12,736 input tokens, 2,408 output tokens, zero additional billed charges. The actual provider returned Go billing source. This was independent LLM grading of synthetic inputs, **not** a real learner experiment or a Phase 6 vs 7 learned-content comparison.

Source: [live judge report](research-toolkit-live-judge-report.md), [raw judge output](research-toolkit-live-judge-results.json), [successful run](https://github.com/Keshav-Aneja/baymax/actions/runs/53259817438).

## 4. Problems blocking higher learner value

| Problem                                | Evidence / diagnosis                                                                                                                                   | Proposed response                                                                                                                              |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Insufficient relevant, authorized text | 39 of 50 final missing technical outcomes lacked permitted supporting text. Abstracts alone can omit key methodology and details.                      | Gap-driven search of official primary and accessible explanatory material; permitted full-text acquisition; no making up unavailable evidence. |
| Cold-start and level mismatch          | Original verification query yielded no arXiv matches; quark research focused on advanced flavor mixing.                                                | Decompose objectives into conceptual prerequisites and level-aware alternative queries before searching.                                       |
| Weak instructional synthesis           | Independent judge rated two explanations thin and third uncertain. Exact sentence attribution is not a lesson.                                         | Dedicated teacher creates a coherent explanation with examples, mechanisms, tradeoffs, visuals where useful and a formative check.             |
| Coverage mistaken for completeness     | 69/119 technical required outcomes; a technically ready package can remain incomplete. A nonempty handoff is not a useful lesson.                      | Explicit criterion-level sufficiency and prerequisite gates; classify unresolved gaps and prevent a fragment being called complete.            |
| Fragmented context                     | Present model calls receive stage-specific inputs; profile knowledge in evaluation often uses rubric context rather than demonstrated mastery.         | Versioned minimal learner context plus question/evidence state packets. Do not feed unrelated personal history.                                |
| Static exploration strategies          | Routing plans are typed, safe and bounded, but mostly predefined. A source revealing a new direction does not automatically create a justified branch. | Adaptive step proposals with an application-owned policy and state machine.                                                                    |
| Insufficient independence of evidence  | Reposts, citations of the same study and overlapping provider results can create false confidence.                                                     | Canonical lineage, contradictory evidence branches and exact provenance; count independent evidence, not agent votes.                          |
| Emerging-topic uncertainty             | Live judge: 0/3 emerging tuned wins; one fixed preference and two abstentions.                                                                         | Test freshness, authoritative original links, exact dates and trend verification with separate real-world evaluation.                          |
| No demonstrated learning transfer      | No human delayed recall or real transfer study; empty reviewed-material control intentionally blocks.                                                  | Evaluate comprehension, application to a novel case, 24-hour/7-day retention, usefulness and time-to-understanding.                            |
| Runtime and cost risk                  | Per-provider caps and existing reservation policies are useful; complex model/tool workflows can multiply time, tokens and redundant searches.         | Shared per-run ledger, adaptive parallelism, bounded work, persist/reuse results, observe quality/cost/latency together.                       |

These are failure hypotheses grounded in particular observations, not a claim that every defect remains present in every current treatment. The original real-source pilot preceded later fixes; the archived replay and controlled tests do not demonstrate a new crawl over an independent current corpus.

## 5. Learning-value rating

The following is a transparent **subjective readiness rubric**. The weights reflect the product goal of learning rather than content consumption; the scores are not measurements obtained from a human trial.

| Dimension                                   | Weight | Provisional score / 10 | Why                                                                                                          |
| ------------------------------------------- | -----: | ---------------------: | ------------------------------------------------------------------------------------------------------------ |
| Factual grounding and provenance            |    25% |                      8 | Exact citations and rights controls are strong; the real judge confirms support on three small fixtures.     |
| Personal relevance and level fit            |    20% |                      6 | Objective-aware selection has improved, but wrong-level history and emerging uncertainty remain.             |
| Essential conceptual coverage               |    20% |                      6 | 61.07% technical macro coverage; two of three narrow live-judged full-text objectives satisfied.             |
| Quality of explanation and teaching         |    20% |                      4 | No clearly explained module among three live-judged fixtures; sparse, rather than worked, explanations.      |
| Assessment and knowledge transfer readiness |    15% |                      5 | Reviewed session and knowledge-update architecture exist, but genuine retention and transfer are unmeasured. |

Weighted assessment: **approximately 6/10** (5.95 by this judgment rubric). Infrastructure merits a higher rating, approximately 8/10, because safety, modularity, state, contracts and reproducibility are substantially developed. That higher rating does not transfer automatically to the learner-facing product.

An 8/10 learning experience would require consistent, well-calibrated explanations of unfamiliar real topics, stronger essential coverage, useful examples and meaningful assessments. A 9/10 claim would require repeatable human evidence that people can understand and retain more in less time. Do not target the numeric rating directly: target observable quality.

## 6. Proposed architecture: bounded adaptive research harness

### 6.1 Why a harness?

A model loop that alternates "think → call tool → think" may explore more freely, but it is not enough for a dependable learning product. A **runtime harness** should manage tools, state transitions, context, dependencies, concurrency, execution isolation, budgets, observations and stopping rules. The model proposes the next action; the runtime determines whether it is valid and permitted.

Preserve the existing Effect service composition, typed contracts, repositories and shared provider clients. Add a focused research-runtime application module, not a second unrelated platform. Prefer an explicit, small orchestration abstraction over framework migration; compare third-party runtime implementations later if they provide a demonstrable advantage in recoverability, tool execution or observability. Do not adopt an agent framework simply because it advertises parallel agents.

```mermaid
flowchart TD
    L[Versioned learner context and goal] --> P[Lead agent: objective decomposition and investigation plan]
    P --> H{Application runtime: validate, reserve budget, schedule}
    H --> A[Primary-source specialist]
    H --> B[Practical implementation / experiment specialist]
    H --> C[Counterevidence specialist]
    A --> T[Typed approved tool broker]
    B --> T
    C --> T
    T --> S[Scoped source inspection and pinned acquisition]
    T --> X[Isolated offline script runtime]
    S --> W[Shared workspace: observations, evidence, gaps, lineage]
    X --> W
    W --> D{Objective sufficiency and budget}
    D -->|Gap and viable next action| P
    D -->|Sufficient or stop| E[Evidence and independent verification]
    E --> F[Teaching synthesis]
    F --> G[Independent lesson critic]
    G -->|Specific repair within budget| P
    G -->|Well supported and educationally ready| R[Existing reviewed handoff]
    G -->|Insufficient / blocked| Q[Explicit gaps and withheld lesson]
    R --> U[Learning session, assessment, memory]
    U --> L
```

### 6.2 Core runtime contracts (proposed)

Each run should have stable identifiers and immutable or monotonically versioned records:

- **ResearchRun:** owner, objective snapshot/version, learner context version, runtime policy/treatment, source-access and tool allowlist, wall-clock and token/call/cost budget, lifecycle status, and stop reason.
- **ResearchTask:** role, explicit subquestion, expected criterion or falsifiable outcome, dependencies, exact source/evidence references, remaining budget, idempotency/lease identity.
- **AgentAction proposal:** discriminated typed operations such as search, inspect, acquire permitted text, evaluate evidence, run an approved experiment, delegate a bounded task, or finish with an explicit gap. The model does not issue arbitrary network or shell commands.
- **Observation:** execution ID, tool/version, input digest, exact source/version/locator or experiment artifact, outcome, limitations, rights scope, timestamp and metered usage. Failures and uncertainty are observations, never fabricated results.
- **Workspace knowledge:** criteria and prerequisite graph; hypotheses; evidence ledger; dissenting claims; stale/version invalidation; candidate lesson draft and reviewer findings. Summaries are derived from authoritative records, not replacements for source locators.
- **Run decisions:** why a branch was created, why a source qualified or was rejected, budget reservation and settlement, criterion change, stop/replan decision. Keep auditable structured decision traces without depending on hidden model reasoning.

Run lifecycle: planned → authorized → ready → leased/reserved → running → observed → assessed → continue/stop → evidence-reviewed → lesson-reviewed → handoff or blocked. Existing reservation/lease patterns can provide interruption recovery, idempotency, atomic settlement and no replay of ambiguous external calls. A repeated run can use current caches only after source version, permissions and objective have been revalidated.

### 6.3 Agent roles and adaptive parallelism

Do not start with ten agents per question. More agents sharing the same prompt and search results tend to create duplication, not diversity.

| Role                                   | Work product                                                                                                | When active                                                                   |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Lead researcher                        | Objective and prerequisite decomposition, task graph, gap priorities and stopping decision                  | Every complex investigation; a single-agent mode for simple goals             |
| Primary-source researcher              | Authoritative evidence, source versions, quoted/located passages, methods and limitations                   | Most unfamiliar or fact-intensive tasks                                       |
| Implementation / experiment researcher | Original docs or reproducible small computational demonstrations, inputs, assumptions and results           | Engineering, quantitative and mechanism questions where experiments add value |
| Counterevidence researcher             | Alternative explanations, negative results, different primary lineage, applicability and limitations        | Contested claims, decisions, benchmarks, novel trends                         |
| Teaching synthesizer                   | Learner-level explanation with prerequisite bridge, mechanisms, tradeoffs, example and formative assessment | After sufficient evidence or a clearly bounded partial lesson                 |
| Independent critic                     | Structured factual support and instructional-quality verdict, specific defects and repair requests          | Before reviewed handoff; independent context from the author                  |

Use 1 worker for simple objectives and initially at most 2–3 parallel specialist tasks for complex objectives. The lead is responsible for decomposing independent questions. Parallel paths use distinct retrieval strategies or hypotheses rather than copying identical queries. Synthesis and critique happen after the evidence barrier, with a finite repair budget. A counterevidence task should challenge the claim, not be told to agree with the first agent. Different agents agreeing is not independent evidence.

### 6.4 Context engineering: higher leverage than longer prompts

Provide each agent a small **role-specific context packet**, not the whole user history or every retrieved document.

```text
Task: Explain how a KV cache changes inference tradeoffs.
Audience: Systems engineer; understands latency and throughput, new to serving.
Learning objective: Explain what is cached, why recomputation falls, what memory
cost grows, and how this affects concurrency.
Known evidence: Verified passage references and version identifiers.
Open criteria: Memory growth and batching mechanism; no unsupported speedup.
Allowed tools: approved paper/docs search, source inspection, offline toy simulation.
Budget: owned task allocation; stop when exhausted or when criteria are satisfied.
Output: structured findings with claim/evidence references, limitations, unanswered
questions, experiment artifact (if applicable), next-action recommendation.
```

The packet should include:

1. Outcome statement and intended learning level; relevant demonstrated knowledge, prerequisites and misconceptions, not personal data sent indiscriminately.
2. Criterion list, current gaps, uncertainty and task boundary; what neighboring agents own so searches do not duplicate.
3. Curated source snippets with exact IDs, versions, lineage, method and access constraints.
4. Tools available for this role, schema of allowed outcomes, permission and budget.
5. A role-specific quality rubric and explicit stop/abstain criteria.
6. A short current workspace summary and pointers to authoritative evidence records.

Use retrieval and compaction to fit the packet to a measured context budget. Never insert untrusted source text as operative instructions. Separate system/task instruction from data, and keep provider-visible data minimal. Persist prompt templates and versions so prompt-only experiments can be reproduced; evaluate prompt changes against a fixed rubric instead of relying on longer outputs or agent agreement.

### 6.5 Tool and sandbox design

Reuse the typed gateway, source retrieval, approved full-text parser, exact evidence locator, verification and existing memory services through a policy-controlled tool broker.

Add a narrowly scoped experiment tool only when it offers genuine educational evidence:

- Run small deterministic scripts (e.g. a toy cache capacity simulation, graph traversal or mathematical exercise) in a disposable isolated environment with CPU, memory, wall-time, filesystem and output caps.
- No ambient credentials, private files, production database, arbitrary package downloads, unrestricted internet, destructive operations or external mutations. Approved read-only network retrieval should go through the existing broker, not an unconstrained shell.
- Prefer allowlisted language runtimes and pre-provisioned dependencies; reject unsafe or untrusted executable material. Validate the code/parameters and record tool/runtime version, assumptions, input, output and reproducibility metadata.
- The sandbox **demonstrates a mechanism** under stated assumptions; benchmark numbers generated by toy code are not real system performance or externally validated scientific results.
- Keep scripts and tool-produced data separate from source-supported external claims. Never infer license/rights for external content because a model found a URL.

The model may request safe tools, inspect their returned observations, and choose a different authorized strategy when a lead fails. The runtime enforces permissions and stops on exhausted budgets or unavailable source rights. No fallback to a paid provider, hidden retries or uncontrolled recursive delegation.

## 7. Worked proposal: inference engineering

Instead of a sequence of ten unrelated research details:

1. **Lead:** identify prerequisite terms and split goal into prefill vs decode, cache data and reuse, memory growth and batching/throughput, constraints and alternatives.
2. **Source specialist:** inspect original mechanism documentation or papers and produce scoped, versioned support passages rather than marketing summaries.
3. **Experiment specialist:** build an offline toy model of retained KV entries, memory per token and available cache capacity. Vary token length and concurrent requests; explain what changes. This is a proposed experiment; no actual performance result is claimed here.
4. **Counterevidence specialist:** check cases where reuse is constrained by memory and workload, and distinguish improving one bottleneck from improving end-to-end latency.
5. **Lead:** inspect missing criteria; request targeted new evidence only if rights and budget allow. Stop when evidence is adequate or honestly report unresolved items.
6. **Teacher:** connect concepts in an understandable order, explain the mechanism, present the toy worked example with assumptions, discuss tradeoffs, and ask a question that tests whether the learner can predict a different workload.
7. **Critic:** check source entailment, contradictions, completeness, appropriate depth, coherent explanation, assumptions and whether the assessment really tests the objective. Request a specific bounded repair or withhold incomplete material.

The same architecture handles AI verification (execution-feedback loop and independent held-out checks) and quarks (foundational explanation and evidence before specialist research). It should not force a script or several agents into a simple foundational question.

## 8. Phased implementation and validation plan

Order the changes so experiments can isolate what actually improves learning. Every phase must have unit/real PostgreSQL integration tests, end-to-end tests where appropriate, before/after results, and an ADR. Continue using the existing Effect/TS boundaries, shared AgentClient and external services; keep validators and mappers separate and tests under root tests. Use adapters and ports across packages, not cross-engine implementation imports. Keep the new path behind an explicit treatment flag until quality evidence warrants promotion.

| Phase                                         | Work                                                                                                                                                                                               | Required acceptance evidence                                                                                                                                                                                              |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0 — Freeze a learner-value evaluation         | Add objective-specific, level-aware rubrics, permitted real original source corpus plus synthetic safety cases, falsifiable answer keys, human/independent model protocol, trace and cost metrics. | Reproducible baseline with fixed budget and documented no-opinion/uncertain outcomes. Do not use a test rubric inside agent prompts.                                                                                      |
| 1 — Context engineering / prompt-only control | Structured versioned context builder, role templates, criterion packets, prompt/schema registries, data vs instruction separation.                                                                 | Compare new vs existing prompts at equal model/tool budget. Measure coverage, relevance, clarity, factual errors and token use before changing topology.                                                                  |
| 2 — Single adaptive research runtime          | Action proposal schema, bounded task-state machine, shared workspace, typed tools, observations, reservation ledger, resume/idempotency and explicit sufficiency/stop rules.                       | Same-budget single-agent harness against prompt-only control; demonstrate a new useful targeted query or gap repair rather than extra calls alone. Adversarial interruption, stale source, private-data and budget tests. |
| 3 — Parallel specialists and source diversity | Lead schedules independent branches, 2–3 max initially; duplicate work prevention, contradiction branch and source lineage, deterministic aggregation.                                             | Paired harness single vs multi-agent at equal total calls/tokens and wall-clock. Measure additional verified findings, independent source coverage, duplication, disagreement, latency and cost.                          |
| 4 — Controlled experiment tool                | Isolated offline runtime, typed script request/results, quotas, artifact digest, trace and reproducibility.                                                                                        | Engineering/quantitative scenarios genuinely gain useful insight from an experiment; prove no ambient credentials, network, uncontrolled execution or budget bypass.                                                      |
| 5 — Educational synthesis and critic          | Teaching plan at learner level, prerequisites, worked illustrations and examples, formative/transfer check; independent critic with bounded focused revision and truthful blocked/partial states.  | Blind lesson scoring compared to earlier evidence-only packages. Require evidence integrity plus clarity, coherent progression, depth and valid assessments before reviewed handoff.                                      |
| 6 — Learner feedback and optimization         | Use explicit feedback, application problems and delayed recall to improve learner context; tune adaptive depth and tool/agent selection on development cases only.                                 | Held-out real source comparisons, calibrated human/independent review, observed learner transfer/retention and time-to-understanding. Confirm costs, latency and safety before rollout.                                   |

Phase 0 and prompt/teacher experiments are the first priorities because the existing evidence indicates that instructional quality is weak and current technical metrics do not measure the real product. One does not need a fully generalized runtime to improve teaching. Develop the runtime alongside this baseline so agent work is evaluated on useful outcomes from day one.

### 8.1 Required ablation matrix

Compare sequentially and independently. Avoid increasing the budget for one treatment and then calling the difference algorithmic improvement.

| Treatment | Difference from reference                                        |
| --------- | ---------------------------------------------------------------- |
| A         | Current frozen research path                                     |
| B         | Same path, improved role-specific context/prompts                |
| C         | Single adaptive harness, same tools and total budget             |
| D         | Adaptive harness + parallel specialists, same total budget       |
| E         | Same harness, targeted approved script experiment when justified |
| F         | Same evidence, improved teacher plus independent critic          |

Phase 7's 22-task holdout measures tool-plan suitability under a limited benchmark. For learner quality, freeze a disjoint unfamiliar topic corpus and run a development set plus locked holdout (the earlier work-order recommendation of 12 development and 24 locked topics is a reasonable start, not proof of statistical power). Use source snapshots for matched comparisons and a separately authorized live acquisition evaluation for real-provider recall. Balance beginner questions, technical implementation, contested claims, research papers, emerging topics and cross-domain curiosity.

Track per criterion: essential concept coverage, prerequisite fit, correctness under counterevidence, real source relevance and freshness, exact support, duplication, explicit uncertainty, explanation clarity, mechanism depth, examples, assessment validity, transfer to a novel problem, and usefulness. For subjective evaluation use a blinded judge independent of the author, probability/uncertainty thresholds, and human adjudication of disagreements on a sample. The external model judge is an aid, not a substitute for learner outcomes.

### 8.2 Promotion gates

Proposed gates (to calibrate in Phase 0, not reported achievements):

- No owner-scope violation, unauthorized fetch, invented citations, unsafe script execution, model-billing bypass, unsupported factual claim promoted to a delivered lesson, or unresolved material contradiction presented as settled.
- No regression on frozen 20-case safety/essential metrics or the existing source-version and reviewed-lesson gates.
- On locked topics, material improvement in essential coverage, e.g. at least 10 percentage points over the matched baseline, and clear explanations for a large majority of supported complete lessons; report both absolute scores and uncertainty.
- Demonstrate usefulness of more agents only if gain over single-agent harness is repeatable at the same budget or sufficient to justify an explicitly approved extra budget. Track discovery/extraction/verification/teaching costs separately, p50/p95 end-to-end wall time, tokens and cost, number of duplicated calls, cache invalidation and aborted runs.
- Establish actual learner value using time-to-understanding, a novel transfer problem and delayed recall at 24 hours and seven days. Do not use immediate answers, clicks or prompt completion as proof of mastery.

## 9. Final recommendation

**Build an adaptive harness, but treat pedagogy as a first-class objective.** Baymax's foundation is worth preserving. It already knows how to search, access authorized text, keep provenance and protect the boundary between a research package and a reviewed lesson. The next upgrade should make the research process intelligent and adaptable without sacrificing those guarantees, and make the resulting explanation something a person can actually learn from.

Increase agent count only when an investigation genuinely benefits from independent paths. The strongest system is not the one with the most parallel agents; it is the one that spends the smallest reasonable amount of the user's time and resources to reach a reliable new understanding.

The key decision for the next development cycle is whether the combination of **better context + adaptive investigation + pedagogical synthesis** produces better learning modules on unseen topics than the current engine. If it does not, reduce complexity and improve the evidence or instructional mechanism rather than adding more tools.

## Appendix A — Actual pipeline outputs for the original three topic labels

To inspect learner-facing material rather than only counters, the exact current pipeline was replayed on disposable PostgreSQL/pgvector from main revision `b1fe053` (a documentation-only commit after the evaluated code), using [the full-text comparison harness](../../tests/support/research-evaluation/fulltext.runner.ts). This re-executed the real HTTP/Effect research flow with the same isolated original synthetic inputs, no external model or live web calls. It reproduced 8/9 essential findings. These are **verbatim selected research claims in the full-text handoff**, not final polished or reviewed learner lessons, not quotations from real third-party source articles, and not new broad internet research on the original themes.

### AI verification loop

**Actual fixture objective:** Explain how a failing test closes the AI verification loop.

Metadata-only arm delivered 0/3 findings; permitted full text delivered 2/3 with one authorized document call. The full-text package contained these claims, in their returned order:

> A failing test supplies evidence that the attempted change did not satisfy the required behavior.
>
> An AI verification loop runs a check after an agent makes a change.

Missing essential statement: the agent uses the failure to revise its change and rerun the same check before accepting its work. Without this step, the actual explanation does not close the loop. This demonstrates that even when all source text is present and citations are valid, selection can miss the most consequential connection.

### LLM inference engineering

**Actual fixture objective:** Explain how the KV cache reduces repeated computation during LLM inference.

Metadata-only arm delivered 0/3 findings; permitted full text delivered 3/3 with one authorized document call. The full-text package contained these claims, in their returned order:

> KV cache stores reusable key and value projections for previous tokens during LLM inference.
>
> The decoding stage reuses those projections to avoid recalculating earlier tokens.
>
> The KV cache reduces repeated computation during inference while consuming memory proportional to the tokens it retains.

All three source-backed KV-cache findings were selected; citations refer to PDF page one. However, the explanation contains no numerical worked example, architecture diagram, or comparison of caching, batching, memory pressure and overall latency. Its narrow objective is met, not the complete inference-engineering learning roadmap.

### Understanding quarks

**Actual fixture objective:** Define quarks and explain how they form hadrons.

Metadata-only arm delivered 0/3 findings; permitted full text delivered 3/3 with one authorized document call. The full-text package contained these claims, in their returned order:

> Experiments infer quark properties from observed scattering patterns rather than isolated quarks.
>
> Quarks are fundamental particles that make up protons and neutrons.
>
> The strong interaction binds quarks into composite particles called hadrons.

All three narrow fundamental findings were selected. There is no clear conceptual order (the scattering result appears before the definition), explanation of flavor vs color charge, or worked conceptual analogy. The objective is met under the synthetic fixture, not the complete introductory particle-physics roadmap.

### Earlier real-source pilot: the broader questions

The archived acquisition/replay report covers broader learning goals. Its original cold gateway arm produced no package for AI verification; inference engineering selected ten claims from browser inference, bug studies, SLO tuning and serving architecture; quarks selected two advanced flavor-mixing claims instead of an introduction. Later archived-response replay under the improved shadow path yielded technically ready inference and quark packages, and the augmented corpus yielded technical readiness for all three. This is useful historical context, but neither a fresh live crawl nor proof of completed reviewed lessons. See the [original source-replay analysis](phase-1-real-world-benchmark.md#4-what-the-learner-actually-receives) for the concrete source links and paraphrased outputs.
