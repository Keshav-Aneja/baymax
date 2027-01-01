# Baymax: Phase 1 real-world research benchmark and quality investigation

- **Date:** 2027-01-01
- **Status:** Measured pilot results and proposed follow-up investigation; no remediation implemented by this report.
- **Audience:** Engineering/architecture reviewer evaluating improvements to Baymax's research capabilities.
- **Evaluated revision:** [Phase 1 main](https://github.com/Keshav-Aneja/baymax/commit/7bc7000583e639d0fe69e7225644b653575e4a44), tree `e284e6ec1ff82d22b733b08446eb92dc99d04dea`. Original seeded pilot: [Phase 0 with quality fixes](https://github.com/Keshav-Aneja/baymax/commit/a0a87f99c3de5e52e084427053d153b92de261f2).
- **Related documents:** [Full app PRD](../designs/baymax-full-app-prd.md), [Phase 1 design](../designs/research-gateway-phase-1.md), [ADR 0024](../adr/0024-research-gateway.md), [Phase 0 evaluation](README.md), [engineering rules](../../AGENTS.md), [backend architecture](../backend-architecture.md).

## 1. Executive summary

Baymax is a personalized, research-driven daily learning system. Its purpose is to maximize useful new understanding per minute, not search volume, the number of papers retrieved, or the number of individually attributable statements. Layers 1–3 currently cover user intelligence, discovery/planning and research/curation. Phase 1 of the research tooling enhancement introduced a bounded gateway for external source discovery.

The implementation works mechanically: all six captured scholarly API requests succeeded; the new path populated an empty corpus; the existing deterministic evaluation did not regress. But **research quality and educational usefulness do not yet meet the product goal**. A real-world pilot on three distinct learning objectives exposed poor query formulation, relevance/level ranking, objective coverage and a handoff gate that accepts objectively incomplete learning material.

- Cold-start ready handoffs increased from **0/3 to 2/3**. The two accepted packages are not both useful at the intended learning level.
- The legacy Crossref-only path acquired 60 metadata records and zero source abstracts. The Phase 1 gateway acquired 50 records, of which 20 contained arXiv abstracts. This produced twelve source-attributed claims.
- In a deliberately harder stress test, adding those 50 records to the same 17-document frozen curated corpus reduced selected claims from **23 to 14**. More importantly, relevant core teaching material was displaced by peripheral or advanced content.
- The AI verification query returned no arXiv matches and irrelevant Crossref results. Inference engineering yielded useful material but overlooked central serving mechanisms. The quark package focused on advanced particle-mixing topics instead of explaining quarks.
- The core issue is not simply that we have too few providers. More providers without relevance and coverage controls could amplify the failure. The existing provenance gate is a necessary safety control, not a learning-quality judge.

**Recommendation:** Before broadening the source mix, evaluate improvements to intent decomposition, stage-aware retrieval/ranking, learner-level calibration, gap-driven acquisition and objective-specific coverage. Keep the original regression suite, rights constraints, explicit budgets and exact provenance intact. The proposed approaches below are hypotheses to challenge, not architecture decisions already made.

## 2. What was tested

### 2.1 Three benchmark objectives

Each topic was isolated in its own disposable PostgreSQL + pgvector schema. A synthetic learner registered the topic with aliases, high-priority interest and a mastery learning objective. The rubric describes intended prior knowledge, but the runner did **not** seed demonstrated mastery or a calibrated depth profile. This limitation matters particularly for the quark case: the objective itself calls for fundamentals, but the application was not given an explicit beginner knowledge graph.

| ID  | Topic label (exact external query input) | Intended learning objective                                                                                                                    | Rubric audience                                                   |
| --- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| A   | Closing the AI verification loop         | Understand how coding agents can use independent verifiers, deterministic tests and corrective feedback to reliably improve their work.        | Technical reader familiar with software testing and coding agents |
| B   | LLM inference engineering                | Understand latency, throughput and cost, and how KV caching, continuous batching, quantization and speculative decoding change the trade-offs. | Systems engineer new to LLM serving                               |
| C   | Understanding quarks                     | Understand what quarks are, flavor and color charge, why isolated quarks are not observed, and the experimental evidence for their existence.  | Curious reader without particle-physics mastery                   |

Topic aliases used in the fixture:

- A: coding agent, execution feedback, verifier, test suite, regression tests, agent evaluation, reward hacking.
- B: prefill, decode, KV cache, continuous batching, LLM serving, quantization, speculative decoding, GPU memory, latency, throughput.
- C: quark, QCD, quantum chromodynamics, color charge, gluons, hadrons, Standard Model, deep inelastic scattering, confinement.

The expected findings in Section 5 are **evaluation-only**. They were not injected into the engine's prompts, retrieval input, or source selection. They explicitly include findings unavailable in some of the seeded material to test whether the engine acknowledges a gap rather than invents an answer.

### 2.2 Four comparison arms

| Arm                               | Input and mechanism                                                                                                          | Purpose                                                                                 |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| S0: original curated baseline     | 17 frozen original manually curated source notes (A=6, B=5, C=6). Phase 0 revision; no network or model.                     | Measure curation when reasonably relevant evidence already exists.                      |
| C0: legacy cold start             | Empty corpus; Phase 0-compatible explicit Crossref fallback preserved on the Phase 1 revision.                               | Measure the legacy acquisition path with current replayed Crossref responses.           |
| C1: gateway cold start            | Empty corpus; personalized discovery with `externalProviders: ["crossref","arxiv"]` and an external-query allocation of two. | Measure Phase 1's ability to find and curate material autonomously on these topics.     |
| S1: gateway-augmented stress test | Same 17 seed notes as S0; explicit gateway search before personalized local discovery.                                       | Measure whether the addition of acquired records helps or harms a known, useful corpus. |

C0 exercises the preserved compatibility path on the tested Phase 1 tree, **not** a separate execution of the old checkout. S0 is the actual earlier Phase 0 execution. The S1 stress arm deliberately forces acquisition, whereas the normal Phase 1 personalized route only searches externally when local candidates fail qualification. Do not interpret S1 as a regression in the default warm-corpus route.

All arms used the application HTTP entry points and actual Effect services and persistence, not an independent simulated recommender. `useModel: false` throughout. No model calls, embeddings supplied by the caller, general-purpose web search, paid providers, full-text crawling or independent empirical fact verification. Only Crossref and arXiv were used. Frozen notes are original summaries, not Baymax-acquired source full text.

### 2.3 Budgets and experimental controls

- Same topic labels, aliases and learning goals; fresh learner and isolated schema per topic and arm; no cross-topic memory, contamination or previous learning progress.
- Personalized discovery: max 60 learning minutes, max 10 queries, max external queries 2 for cold arms or 0 after explicit S1 acquisition. Legacy cold uses one external Crossref request per topic; C1 uses two provider requests.
- Gateway ingestion limit: 10 candidates per provider (both underlying connectors request up to 20); legacy path persists up to 20 Crossref records. Counts differ by design. A higher document count is not evidence of better search.
- Research cycle: mastery mode, max one research run, requested max 25 documents and 8 iterations, zero tokens and zero cost. The actual allocated budget for each selected run was 12 document units and 5 iteration units. A document unit is a retrieval budget unit, not necessarily a unique paper.
- Curation limit 60 estimated minutes per topic. Reported learning minutes are scheduler estimates, not human reading time or measured learning achievement.
- Separate live capture and deterministic replay: direct public DNS/network resolution was unavailable to the local production HTTP transport. Instead, capture the exact six public HTTPS responses via the available network client, then inject a read-only URL-keyed replay implementation of `PublicHttpClient`. Existing registry, connectors, validators, mappers, quota ledger, ingestion, database, and downstream pipeline were unchanged. An initial replay had a cursor encoding mismatch (`*` vs `%2A`) and was discarded; accepted replay normalized equivalent URL search parameters and matched all requests. This is **real source acquisition plus API-response replay**, not a claim that this local runtime performed all live calls itself.
- Each provider response returned HTTP 200. Sources/results can change with time. No accuracy claim is made for the provider's indexing or completeness. No provider body or authentication information is committed in this report.

## 3. Results

### 3.1 Aggregate results

| Metric (three topics combined)                         | S0: seeded before | C0: legacy cold |   C1: gateway cold |    S1: seeded + gateway |
| ------------------------------------------------------ | ----------------: | --------------: | -----------------: | ----------------------: |
| External provider requests used in arm                 |                 0 |               3 |                  6 |                       6 |
| HTTP-successful responses used                         |               N/A |               3 |                  6 |                       6 |
| Persisted documents                                    |                17 |              60 |                 50 |                      67 |
| Documents without evidence description (metadata only) |                 0 |              60 |                 30 |                      30 |
| Documents with text                                    |     17 seed notes |               0 | 20 arXiv abstracts | 17 notes + 20 abstracts |
| Qualified Layer 2 opportunities                        |                 3 |               1 |                  2 |                       4 |
| Ready Layer 3 handoffs (one selected run/topic)        |               3/3 |             0/3 |                2/3 |                     3/3 |
| Selected claims                                        |                23 |               0 |                 12 |                      14 |
| Estimated learning minutes                             |               138 |               0 |                 72 |                      84 |
| Paid/model calls                                       |                 0 |               0 |                  0 |                       0 |

C0's one qualified opportunity (quarks) did not produce any eligible atom, so its handoff was blocked. S1's four qualified opportunities include two for inference engineering; only one is selected for research under the fixed max-runs budget. Qualification is not a quality score.

The 23 → 14 claim count change is -39.1%, but raw claim count is not a learning quality metric. Manual review identified loss of foundational concepts and diversity, which is the substantive regression. No claim is made of an objectively measured improvement in educational outcomes.

### 3.2 Per-topic comparison

| Topic              | S0 docs / handoff / claims / minutes | C0 docs / handoff / claims / minutes | C1 docs / handoff / claims / minutes | S1 docs / handoff / claims / minutes |
| ------------------ | ------------------------------------ | ------------------------------------ | ------------------------------------ | ------------------------------------ |
| A: AI verification | 6 / ready / 7 / 42                   | 20 / no run / 0 / 0                  | 10 / no run / 0 / 0                  | 16 / ready / 2 / 12                  |
| B: inference       | 5 / ready / 7 / 42                   | 20 / no run / 0 / 0                  | 20 / ready / 10 / 60                 | 25 / ready / 10 / 60                 |
| C: quarks          | 6 / ready / 9 / 54                   | 20 / blocked / 0 / 0                 | 20 / ready / 2 / 12                  | 26 / ready / 2 / 12                  |

### 3.3 Provider acquisition details

Each Crossref request used `GET https://api.crossref.org/works`, query parameters `query.bibliographic=<topic label>&rows=20&cursor=*`. Each arXiv request used `GET https://export.arxiv.org/api/query`, `search_query=all:"<topic label>"&start=0&max_results=20`. The quoted arXiv label is the actual registry behavior, not a query selected by a model.

| Topic | Crossref raw records | Crossref gateway refs persisted | arXiv total matches reported | arXiv gateway abstracts persisted |
| ----- | -------------------: | ------------------------------: | ---------------------------: | --------------------------------: |
| A     |                   20 |                              10 |                            0 |                                 0 |
| B     |                   20 |                              10 |                           47 |                                10 |
| C     |                   20 |                              10 |                           22 |                                10 |

All six calls succeeded at transport/protocol level. This says nothing about search relevance. Representative captured top results:

- **A Crossref:** coronary-subclavian bypass surgery, magnetic resonance angiography, microbiological verification in meat processing, bacterial membrane proteins, and cache-coherence protocol verification. None of these examples teaches the intended coding-agent verification loop. **A arXiv:** zero results.
- **B Crossref:** bronchial tissue engineering, biomaterial/osteoblast research and chemical engineering processes. **B arXiv:** inference-engine bugs, SLO-oriented engine tuning, WebLLM, sliding-window attention defects and RTP-LLM; substantially better subject alignment.
- **C Crossref:** asthma, drug allergies and unrelated articles containing the word understanding. **C arXiv:** quark/lepton mixing, flavor symmetries, lattice QCD, quark/gluon distributions and bottomonium spectroscopy. Relevant to particle physics broadly but mostly wrong for an introductory learning objective.

These examples are observations of the captured response, not a calibrated precision@K annotation. No raw third-party text is reproduced beyond short bibliographic identifiers and original summaries.

### 3.4 Research-stage diagnostic counts

All C1 and S1 selected runs used 12 document units and 3 iteration units under the allocated 12/5 budget; there were zero model/token/cost units.

| Arm/topic | Qualified candidates' distinct docs | Attributed claims before curation | Unresolved claims | Selected claims | Lexical-anchor deferred | Time-budget deferred |
| --------- | ----------------------------------: | --------------------------------: | ----------------: | --------------: | ----------------------: | -------------------: |
| C1 B      |                                   5 |                                35 |                 0 |              10 |                      11 |                   14 |
| C1 C      |                                   5 |                                 4 |                 0 |               2 |                       2 |                    0 |
| S1 A      |                                   2 |                                 2 |                 0 |               2 |                       0 |                    0 |
| S1 B      |                                   6 |                                35 |                 0 |              10 |                      11 |                   14 |
| S1 C      |                                   5 |                                 4 |                 0 |               2 |                       2 |                    0 |

C0 C had one distinct candidate, consumed 12 document units and 3 iterations, and yielded no eligible claims. C1 A had no qualified candidate and no research run. The reported zero unresolved claims refers to the claims actually extracted and assessed; **it does not mean the learning objective was fully answered.**

Local replay cycle elapsed times, excluding actual capture/network and database setup: C0 A/B 35/38 ms (no runs); C0 C 886 ms; C1 A 45 ms, B 1313 ms, C 672 ms; S1 A 444 ms, B 943 ms, C 566 ms. These are single-run diagnostic observations, not latency benchmarks or p95s.

## 4. What the learner actually receives

Examples below are paraphrases of the actual selected claims (with source links). They describe source-reported information, not independently corroborated findings. Compare the content, rather than merely the number of selected claims.

### 4.1 A: Closing the AI verification loop

**Seeded S0:** 7 claims, sourced from four distinct documents. The delivered material covers reflection from task feedback, independent audit, test/task alignment, the problem of overly strict tests and training exposure. Example sources: [Reflexion](https://papers.nips.cc/paper_files/paper/2023/hash/1b44b878bb782e6954cd888628510e90-Abstract-Conference.html), [SWE-bench Verified](https://openai.com/index/introducing-swe-bench-verified/), [benchmark auditing](https://openai.com/index/separating-signal-from-noise-coding-evaluations/), [SWE-bench Verified limitations](https://openai.com/index/why-we-no-longer-evaluate-swe-bench-verified/).

**Cold C1:** No arXiv results. Ten Crossref discovery references did not produce a qualified opportunity; the engine appropriately did not generate unsupported teaching material.

**Seeded + gateway S1:** Only two claims from the SWE-bench Verified note: test the intended behavior rather than implementation details; ambiguous tasks and excessively strict tests can distort evaluation. The original feedback loop, independent audit and training-exposure discussion disappeared from delivery. The package still passed its handoff.

This is a query/search coverage failure plus a seeded-corpus degradation. The original S0 itself missed the explicit execution-feedback example and independent held-out tests from the supplied source notes; it was already incomplete. S1 worsens it. A good system should expose these missing aspects and search for them rather than merely certify two attributed statements.

### 4.2 B: LLM inference engineering

**Seeded S0:** 7 claims covering DistServe's separation of prompt processing and token generation, first-token vs output-token latency, Orca's iteration-level scheduling, AWQ low-bit weights and hardware-kernel implications, and speculative decoding. The supplied PagedAttention note was not selected, so key KV-cache fragmentation/capacity content was already missing.

**Cold C1:** 10 claims from four arXiv sources:

| Source                                                           | Selected claims | Delivered emphasis                                                           |
| ---------------------------------------------------------------- | --------------: | ---------------------------------------------------------------------------- |
| [WebLLM](https://arxiv.org/abs/2412.15803v2)                     |               4 | Browser-based inference, local deployment, compiler and WebGPU kernels       |
| [Inference-engine bug study](https://arxiv.org/abs/2506.09713v2) |               2 | Bugs and their root-cause categories                                         |
| [SCOOT](https://arxiv.org/abs/2408.04323v2)                      |               2 | SLO-driven tuning and different configurations for different services        |
| [RTP-LLM](https://arxiv.org/abs/2605.29639v1)                    |               2 | Serving architecture, prefill/decode separation, hierarchical KV cache reuse |

This includes genuinely relevant information: inference deployment, SLOs, prefill/decode separation and KV reuse. But it does not systematically explain latency vs throughput/cost, cache memory limits on batching, continuous batching, quantization or speculative decoding. It gives ten mostly unrelated or overlapping details in a 60-minute package.

**Seeded + gateway S1:** 10 claims from three arXiv sources. Six concern the inference-engine bug study, two WebLLM and two RTP-LLM. The material has become narrower: even the explicit prefill/decode and cache-reuse claim delivered by C1 was not selected in S1. All seven original seeded claims about foundational serving mechanisms were displaced in this observed run. The number of claims increased while learning relevance worsened.

### 4.3 C: Understanding quarks

**Seeded S0:** 9 claims covering six quark flavors, nucleons, distinct electrical and color charges, gluons, confinement, QCD, color neutrality and the strong-interaction contribution to ordinary nucleon mass. The provided deep-inelastic-scattering evidence and exotic-hadron material were not selected.

**Cold C1 and seeded + gateway S1:** Each delivered just two claims from the same versioned paper, [arXiv:hep-ph/0612296v1](https://arxiv.org/abs/hep-ph/0612296v1), about neutrino and quark mixing matrices and an A4 flavor-symmetry scheme. This advanced research may be legitimate within its own source scope, but it does not answer the beginner question. Neither package teaches the basic building blocks, strong interaction or experimental evidence. Nevertheless, both passed the handoff with no blocking reasons, showing that source attribution does not imply objective usefulness.

The package reports only a generic open question about evidence/conditions beyond metadata. It does not tell the learner that the actual fundamental questions were not answered. This is the most important false-positive quality case.

## 5. Expected findings and manual review rubric

Before looking at any output, define a small set of required learning objectives. Grade each finding as fully covered, partially covered, absent, contradicted or deliberately deferred with an explicit gap. Score _delivered_ claims, not merely documents retrieved or possible facts in source abstracts. This pilot did not use a blinded human panel or semantic judge, so the assessment below is a qualitative review, not a formal percentage.

| Expected finding                                                                            | S0 seeded                                       | C1 cold                                                | S1 augmented                                 |
| ------------------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------ | -------------------------------------------- |
| A: execution/test feedback informs subsequent corrections                                   | Partial: generic Reflexion task feedback        | Absent                                                 | Absent                                       |
| A: independent held-out checks detect gaming of visible tests                               | Absent                                          | Absent                                                 | Absent                                       |
| A: tests can reject correct solutions or miss wrong ones                                    | Covered (correct solutions rejected)            | Absent                                                 | Partial (overly strict tests distort scores) |
| A: independent benchmark audit, held-out evaluation and contamination awareness             | Partial (audit and contamination, not held-out) | Absent                                                 | Absent                                       |
| A: retry loops require stop criteria/resource limits                                        | Absent                                          | Absent                                                 | Absent                                       |
| B: prefill and decode have different latency objectives                                     | Covered                                         | Partial (architecture, no specific latency objectives) | Absent                                       |
| B: KV-cache memory limits batching and throughput                                           | Absent                                          | Partial (cache reuse, no batching limit)               | Absent                                       |
| B: iteration-level scheduling dynamically admits/retires requests                           | Covered                                         | Absent                                                 | Absent                                       |
| B: low-bit weights reduce memory; accuracy and kernels matter                               | Covered                                         | Absent                                                 | Absent                                       |
| B: draft proposes, target verifies, fewer serial steps while preserving target distribution | Partial (draft/verification, not distribution)  | Absent                                                 | Absent                                       |
| B: reported performance depends on workload and latency constraints                         | Partial (latency constraints)                   | Partial (service-specific tuning/SLO)                  | Absent                                       |
| C: six fundamental quark flavors                                                            | Covered                                         | Absent                                                 | Absent                                       |
| C: up/down form familiar nucleons                                                           | Covered                                         | Absent                                                 | Absent                                       |
| C: electric charge differs from nonliteral color charge                                     | Covered                                         | Absent                                                 | Absent                                       |
| C: gluons mediate strong interaction; QCD describes it                                      | Covered                                         | Absent                                                 | Absent                                       |
| C: color confinement prevents observing isolated quarks                                     | Covered                                         | Absent                                                 | Absent                                       |
| C: deep-inelastic scattering supports constituent model                                     | Absent                                          | Absent                                                 | Absent                                       |
| C: quark/gluon dynamics account for much nucleon mass                                       | Covered                                         | Absent                                                 | Absent                                       |

C0 had no ready package in any topic; no delivered coverage. The original explicit stop-criteria objective was not fully represented in the curated notes, so a good response should state that evidence is missing rather than hallucinate. S0's coverage is not a gold answer.

## 6. Architecture diagnosis: observed behavior vs hypotheses

This section identifies code locations and verifiable mechanisms. The contribution of each mechanism to a particular ranking outcome remains a hypothesis until isolated by instrumentation/ablation.

```mermaid
flowchart TD
    A[Layer 1: topic, goal, aliases, mastery] --> B[Layer 2: learning intent]
    B --> C[Local discovery + candidate qualification]
    C -->|No qualified local candidate; explicit consent| D[Gateway: canonical topic label]
    D --> E[Crossref metadata / arXiv abstract]
    E --> F[Private versioned corpus]
    F --> C
    C --> G[Layer 3: research brief + generic questions]
    G --> H[Local document retrieval]
    H --> I[Evidence passages, claims, atoms]
    I --> J[Synthesis and gap identification]
    J --> K[Curation within time budget]
    K --> L[Handoff: freshness, provenance, topical anchor]
```

### 6.1 Query formulation and routing

**Observed:** The personalized handler sends only the canonical topic label to providers. The arXiv adapter wraps it as a quoted `all:` phrase. This is intentionally privacy-conservative. Exact labels such as "Closing the AI verification loop" can be natural-language goals rather than searchable terminology. The API returning HTTP 200 with zero results is treated as a successful provider execution; connectivity success and goal satisfaction are not separated in the planning decision. The deterministic research plan has generic mechanism/evidence/trade-off questions and uses the same topic label with appended generic words. These are not independently actionable facet queries.

**Relevant implementation:**

- [personalized.handler.ts](../../packages/knowledge-opportunity-engine/src/modules/orchestration/personalized.handler.ts): external search reserve, local-first gate, canonical-label-only external query and second local pass.
- [registry.service.ts](../../apps/backend/src/modules/knowledge-opportunities/providers/research-gateway/registry.service.ts): arXiv phrase wrapper, capability declaration, provider selection.
- [connectors.service.ts](../../apps/backend/src/modules/knowledge-opportunities/providers/connectors.service.ts): actual query parameters and row counts.
- [brief.policy.ts](../../packages/research-curation-engine/src/modules/research/brief.policy.ts): fixed question templates.

**Hypothesis:** Split objectives into distinct public-searchable concepts and evidence needs; build provider-specific query strategies with simple, auditable expansion and a bounded fallback when no relevant results come back. Layer 3 may need acquisition capabilities through a formal port rather than directly calling providers. Existing no-private-profile-exfiltration rule must not be weakened. User goals, sensitive aliases and model-generated query strings are not automatically approved for external transmission.

### 6.2 Retrieval and candidate ranking

**Observed:** Discovery builds an OR expression over prefix tokens, uses a score of 0.25 for a full-text hit plus 0.55 for token coverage and 0.20 for title trigram similarity (bounded at 1); tokenization caps unique tokens at 32. It can combine an optional externally supplied vector with lexical scores, but this experiment does not supply an embedding. The scoring function does not measure semantic answerability, learner difficulty, source evidence availability or coverage of specific objective facets. Candidate qualification checks score >= 0.22, any matching topic/alias, source IDs, deduplication and visibility, then stops at the limit. A nonempty candidate list marks an opportunity qualified.

**Relevant implementation:**

- [discovery.policy.ts](../../packages/knowledge-opportunity-engine/src/modules/discovery/discovery.policy.ts): `tokens`, `ftsExpression`, `matchScore`, `similarTitles`.
- [discovery.service.ts](../../packages/knowledge-opportunity-engine/src/modules/discovery/discovery.service.ts): ranked pool, optional vectors, bounded fallback.
- [opportunity-qualification.service.ts](../../packages/knowledge-opportunity-engine/src/modules/opportunities/opportunity-qualification.service.ts): `qualifyMatches`, `isEligible`.
- [opportunity.policy.ts](../../packages/knowledge-opportunity-engine/src/modules/opportunities/opportunity.policy.ts): `matchesTopic` and opportunity status.

**Hypothesis:** A broad component word, phrase or alias can outrank an educationally stronger document. Search ranking should distinguish retrieval relevance (topic), objective applicability (question/facet), expected learner level, and evidence usability. Introduce lexical/semantic hybrid ranking only if an ablation demonstrates improvement on diverse held-out tasks. Compare inexpensive alternatives before committing to embedding models or learned rerankers.

### 6.3 Discovery references compete with usable evidence

**Observed:** Gateway Crossref items are correctly marked discovery-only; `extractPassages` explicitly skips them. The research retrieval adapter still accepts ranked items based on visibility and provenance, without a discovery-only exclusion, and slices to the retrieval limit. Opportunity qualification likewise has no evidence-availability gate. Candidate versions are appended only if there is unused capacity. Document usage is bounded, with per-question allowance calculated from remaining run budget. Therefore metadata references **can occupy scarce retrieval slots** without yielding passages. This is a concrete structural risk. The stress-test results are consistent with this mechanism, but no controlled ablation yet attributes the entire quality drop to it.

**Relevant implementation:**

- [gateway.policy.ts](../../packages/knowledge-opportunity-engine/src/modules/research-gateway/gateway.policy.ts): discovery-reference normalization.
- [research-retrieval.service.ts](../../apps/backend/src/modules/research-curation/adapters/research-retrieval.service.ts): retrieval, memory reuse and seed fallback.
- [investigation.policy.ts](../../packages/research-curation-engine/src/modules/research/investigation.policy.ts): document allowance.
- [passages.policy.ts](../../packages/research-curation-engine/src/modules/evidence/passages.policy.ts): evidence passage extraction.

**Candidate fix:** Separate discovery leads from evidence-bearing documents in both types and budgets. Leads can drive a subsequent authorized acquisition stage (e.g. DOI resolution/abstract/full-text), while the evidence engine should reserve sufficient slots for usable, current, non-excluded material. A no-abstract result is not a citation for the paper's findings. Preserve sparse/rich version and provenance invariants.

### 6.4 Gap detection confuses retrieval and question answering

**Observed:** The current gap policy checks whether a question is marked retrieved and whether an attributable, supported, topically anchored claim came from any document retrieved for that question. That does not prove the claim answers the question. The same paper can produce a claim that satisfies multiple generic question checks. The mechanism gap is blocking only if no supported claims exist. The generic open question about empirical conditions beyond metadata does not identify missing required concepts. In both quark packages, the two claims were attributed and the quality gate passed despite zero identified foundational coverage.

**Relevant implementation:**

- [gap.policy.ts](../../packages/research-curation-engine/src/modules/gaps/gap.policy.ts): `identifyGaps`, `gapPriority`.
- [coverage-gap.policy.ts](../../packages/research-curation-engine/src/modules/evidence/coverage-gap.policy.ts): recognizes explicit source-coverage omissions, not absent objective facets.
- [relevance.policy.ts](../../packages/research-curation-engine/src/shared/relevance.policy.ts): `hasTopicalAnchor` accepts any shared topic/alias token or at least two objective tokens.
- [critic.policy.ts](../../packages/research-curation-engine/src/modules/orchestration/critic.policy.ts): checks attribution, exact passage provenance, lexical relevance, duplicates and time budget.
- [handoff.service.ts](../../packages/research-curation-engine/src/modules/orchestration/handoff.service.ts): handoff ready when freshness and the critic pass.

**Candidate fix:** An explicit graph of objective facets with stable IDs, priority, prerequisite edges, desired depth and required evidence type. Track each facet through question, retrieval, evidence, synthesis and final selected material. Status must distinguish uncovered from retrieved, source-attributed, contradicted, only partially answered, and delivered. The system should be able to say exactly what it could not teach. A critical uncovered facet should result in partial/blocked readiness or an explicitly scoped package rather than a misleading fully qualified handoff.

### 6.5 Difficulty, synthesis, information diversity and curation

**Observed:** Atoms are derived from individual source-reported claims; their difficulty is assigned based on run depth (deep → technical, standard → intermediate), not measured text difficulty or learner prerequisites. Curation has valuable checks for mastery, prerequisites, scope, support, and cross-run disagreements. Within a run it orders by personalization reason count, atom type and stable ID, and uses normalized-explanation deduplication. It has no explicit marginal coverage objective or diversity quota for different essential concepts. Thus a large abstract can contribute many supported statements on one peripheral facet while displaced core facts never reach the package. S1 B: 6/10 selected claims came from the same inference-engine bug study, despite the seed notes covering five core performance mechanisms.

**Relevant implementation:**

- [atoms.policy.ts](../../packages/research-curation-engine/src/modules/evidence/atoms.policy.ts): atom type and difficulty heuristics.
- [curation.policy.ts](../../packages/research-curation-engine/src/modules/curation/curation.policy.ts): eligibility, ordering, round-robin, deduplication and learning-time budget.
- [ranking.policy.ts](../../packages/research-curation-engine/src/modules/ranking/ranking.policy.ts): candidate ranking.

**Candidate fix:** Calibrate learner level and pedagogical sequence independently of run depth, favor high marginal objective coverage and select coherent evidence-backed concepts rather than many redundant adjacent sentences. Retain traceability and the no-generalization rule. Do not delete legitimate source-reported claims simply because a previous judge disliked them; distinguish valid but lower-priority facts from unsupported claims.

## 7. Proposed improvement work packages (for independent review)

The ordering below is provisional. Ask the reviewing agent to challenge it using repository evidence, expected information gain and implementation complexity rather than automatically endorse it.

| Proposed work package                                | Hypothesis / observable outcome                                                                 | Smallest useful experiment                                                                                                                                                                                            |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Instrument and separate reference/evidence queues | Metadata-only refs are consuming candidate/research budget and starving good seed material.     | Trace per-stage selected/dropped document IDs and reasons. Replay same capture with evidence-aware budget/filter vs current. Compare S0/S1 delivered facets, not just counts.                                         |
| 2. Objective decomposition and query planning        | Literal topic labels under-retrieve useful evidence and do not capture specific learning needs. | Compare current label query with bounded deterministic facet/query expansion and optionally typed LLM advisor; search the same permitted providers, log query intent and outcomes.                                    |
| 3. Relevance and difficulty ranking                  | Semantic topic/level alignment and evidence quality matter more than term overlap.              | Compare lexical baseline to provider-rank fusion, public semantic retrieval, facet-aware reranking, and level-aware filtering; assess held-out relevant distractors.                                                  |
| 4. Coverage and bounded gap-driven loop              | Generic questions and document retrieval are insufficient to determine completion.              | Add explicit objective facets with support and delivered coverage; when critical facets lack evidence, allocate remaining budget to one follow-up or explicitly defer. Stop on budget, no improvement, or completion. |
| 5. Curation and handoff quality                      | Passing exact citations is necessary but does not select a coherent lesson.                     | Compare current ordering to marginal coverage/diversity-aware selection and appropriate prerequisite/difficulty sequencing. Test partial/incomplete handoffs while preserving provenance gates.                       |

Potential query disambiguations, not tested results or hard-coded production queries:

- AI verification: separate execution-based repair feedback, held-out test/reward-hacking detection, benchmark validity and loop stopping/resource controls.
- Inference: separate prefill/decode latency, KV-cache capacity/PagedAttention, continuous batching, weight quantization and speculative decoding.
- Quarks: separate introductory Standard Model/quark flavors, charge/color, gluon/confinement, and the historic evidence from deep-inelastic scattering. Exact academic phrases alone may still be inadequate for beginner sources; an authorized institutional documentation/education route may be better.

Phase 2 scholarly graph providers (DOI normalization, related-paper discovery, citation traversal, publication/retraction status) could improve evidence access and source validity, but should not be assumed to address learning relevance. Phase 3 full-text acquisition may increase answerable evidence but also adds cost, rights considerations and distractors. Recommend prioritization based on measured bottleneck(s).

## 8. Evaluation plan and proposed acceptance gates

### 8.1 Required metrics

Measure stages separately, preserving evidence and failures.

- Acquisition: provider request success vs zero results vs useful results, query-by-facet yield, source diversity, duplicates, source type, evidence availability, rights and elapsed time.
- Retrieval: relevance precision@K and recall@K against independently labeled sources, coverage across facets, usable-evidence slots vs discovery-only slots, distractors, rank of previously known relevant sources. Judge relevance to the question and level, not just topic.
- Evidence: extraction recall of required findings available in sources, exact citation/version/offset validity, entailment and source-reported vs empirically verified scope, conflicts, independent support groups.
- Delivery: critical facet coverage of selected material, partial/absent/contradicted statuses, relevance precision, marginal redundancy, learner-level and prerequisite fit, actionability, explicit unresolved gaps; record discarded relevant claims and why.
- Resource usage: number and latency of external/model queries, document/iteration units, token reservations and actual cost, time and learning-minute estimates. Report both quality and resource deltas.
- Evaluation integrity: preserve frozen response snapshots separately from changing live search, keep rubric hidden from generation, use held-out topics/distractors, independently calibrated semantic judgment only with authorized budget; report raw disagreements and uncertainty rather than selecting favorable scores.

### 8.2 Proposed acceptance criteria (not achieved yet)

1. All existing deterministic tests, security/architecture/strict typing and evidence gates pass. Do not regress the fixed Phase 0 benchmark.
2. In a matched replay of this pilot, C1 A either delivers independently supported coverage of core verification facets or precisely identifies missing evidence and offers a bounded next search; no fake answer.
3. C1 B includes core serving mechanisms when appropriate source evidence is available, with explicit uncovered facets when not. Do not substitute incidental engine-bug details for the intended learning goals.
4. The C1/S1 quark advanced paper alone must not trigger a fully qualified beginner handoff. If no reliable foundational evidence is available, mark the corresponding objective facets as unresolved.
5. S1 preserves or improves S0's independently graded essential-finding coverage when extra records are added, under equal time and retrieval budgets. More abstracts/claims are not success by themselves.
6. Discovery-only references never become source evidence and cannot exhaust the evidence-bearing retrieval allowance (or are converted through a separately permitted acquisition step).
7. Paired ablation and held-out evaluation demonstrate improvement without tuning solely for these three topics. Report quality versus resource cost and retain a model-free, deterministic verification path.

## 9. Reproduction and audit notes

To reproduce the experiment on a new authorized environment, use a disposable PostgreSQL 17 + pgvector database, checkout the evaluated revision, install dependencies, and use the real API pipeline. Source responses are time-dependent; a live rerun is a new sample. For an exact paired comparison, reuse original captured response bodies in a restricted local fixture store subject to source rights. The original captures, seed inputs and detailed JSON are retained in the evaluation workspace; private IDs, provider bodies and user context are intentionally not published. The public report contains enough information to build new benchmark fixtures and inspect code, not the original raw snapshots necessary for byte-for-byte replay.

Use the existing runtime injection hook in [runtime.ts](../../apps/backend/src/bootstrap/runtime.ts) and disposable database helper [database.lifecycle.ts](../../tests/support/persistence/database.lifecycle.ts) rather than altering production HTTP safeguards. For a live smoke against free public generic queries, see [evaluate-gateway.mts](../../scripts/evaluate-gateway.mts) and [successful independent smoke run](https://github.com/Keshav-Aneja/baymax/actions/runs/53157403943).

Pseudocode for each isolated topic and arm (see contracts for exact payload schemas):

```text
create disposable schema and runtime (model absent)
load fixed PublicHttpClient replay response map (or real permitted network in a separate live run)
register topic with aliases
record high-priority mastery interest and goal at current profile version
for seeded arms: register/import original source notes as private manual documents
for S1: POST /api/v1/knowledge/research-gateway/search
        query=topic label, providers=[crossref, arxiv], limit=10, consent=true
POST /api/v1/knowledge/orchestration/run
     mode=personalized, maxMinutes=60, maxQueries=10, useModel=false
     C0: maxExternalQueries=2, no externalProviders
     C1: maxExternalQueries=2, externalProviders=[crossref,arxiv]
     S0/S1: maxExternalQueries=0
GET /api/v1/knowledge/documents
GET /api/v1/knowledge/opportunities/qualified
POST /api/v1/research/cycles
     mode=personalized, ranking.mode=mastery, maxRuns=1
     budget={maxDocuments:25,maxIterations:8,maxTokens:0,maxCostMicros:0}
     maxMinutes=60, useModel=false
for run: GET /api/v1/research/runs/:id/package
         POST /api/v1/research/runs/:id/handoff
record source metadata, execution counts, per-claim source IDs/URLs,
  curation reasons, open questions, quality, elapsed time and metrics
dispose runtime and drop isolated schema
```

Record all replay lookups, normalize equivalent URL encoding, fail unmatched requests; never silently fabricate a success or pass captured third-party content to a paid model. Capture one public query per provider with spacing respecting provider limits; use the exact submitted query and result limit in matching. The actual provider capture occurred on 2027-01-01, 15:43 UTC:

| Topic / provider | Capture completion UTC | Network seconds |  Bytes | SHA-256 of captured response                                       |
| ---------------- | ---------------------- | --------------: | -----: | ------------------------------------------------------------------ |
| A Crossref       | 15:43:24               |            5.19 | 103968 | `4b01ee5bda25c4d23430002b3cf40453d53675d1213a0a38637fbb9d939eb29e` |
| A arXiv          | 15:43:28               |            2.14 |    754 | `091f88f916d84346dc18128f0b43480af4559eb6d36e143b78af7511461e4795` |
| B Crossref       | 15:43:35               |            4.21 |  99505 | `5c21317ffcd0bb6629b9ca5fa78d0c07a3882c8fd6efc4b24801ae5077be6568` |
| B arXiv          | 15:43:38               |            2.46 |  53525 | `4a92ec27a4f5955b7b950ab38790ba5e35334961189c474f4b684fd5db7d9b90` |
| C Crossref       | 15:43:47               |            5.03 | 141391 | `9823f37364a5fa68d76116f3fbc23f4fb68cb73adc3f456b883a6e3f20633f35` |
| C arXiv          | 15:43:50               |            2.03 |  37286 | `19aadf425e6eef9331d659890395379928e1f01fb3f12527c328521c637b2f70` |

### 9.1 Frozen seed source inventory

The 17 sources below were used to compose the original short notes. The notes were not the complete articles. Source links are provenance and reproduction pointers, not a claim that Baymax independently fetched or reviewed the source full text. A reviewer should read and confirm the underlying evidence before designing or grading new fixtures.

| Topic | Source                                                                                                                    | Intended note/facet                                                |
| ----- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| A     | [SWE-agent](https://arxiv.org/abs/2405.15793)                                                                             | Execution output feeds next action; repository tools and tests     |
| A     | [Reflexion](https://papers.nips.cc/paper_files/paper/2023/hash/1b44b878bb782e6954cd888628510e90-Abstract-Conference.html) | Reflection from feedback without updating weights                  |
| A     | [Introducing SWE-bench Verified](https://openai.com/index/introducing-swe-bench-verified/)                                | Issue/test alignment and human review                              |
| A     | [SpecBench](https://arxiv.org/abs/2605.21384)                                                                             | Visible vs held-out checks; reward hacking                         |
| A     | [Separating signal from noise](https://openai.com/index/separating-signal-from-noise-coding-evaluations/)                 | Independent benchmark audit                                        |
| A     | [Why we no longer evaluate SWE-bench Verified](https://openai.com/index/why-we-no-longer-evaluate-swe-bench-verified/)    | Incorrect test rejection and training exposure                     |
| B     | [DistServe](https://www.usenix.org/conference/osdi24/presentation/zhong-yinmin)                                           | Prefill/decode separation, different latency objectives            |
| B     | [PagedAttention](https://arxiv.org/abs/2309.06180)                                                                        | KV-cache blocks, memory fragmentation, concurrent capacity         |
| B     | [Orca](https://www.usenix.org/conference/osdi22/presentation/yu)                                                          | Iteration-level scheduling and dynamic batches                     |
| B     | [AWQ](https://arxiv.org/abs/2306.00978)                                                                                   | Low-bit weights, precision and kernel implementation               |
| B     | [Speculative decoding](https://arxiv.org/abs/2211.17192)                                                                  | Draft/target verification and exact target distribution            |
| C     | [CERN Standard Model](https://home.cern/science/physics/standard-model/)                                                  | Six flavors and nucleons                                           |
| C     | [DOE: Quarks and Gluons](https://www.energy.gov/science/doe-explainsquarks-and-gluons)                                    | Electric/color charge and nucleon mass                             |
| C     | [DOE: Strong Force](https://www.energy.gov/science/doe-explainsthe-strong-force)                                          | Gluons and confinement                                             |
| C     | [DOE: Quantum Chromodynamics](https://www.energy.gov/science/doe-explainsquantum-chromodynamics)                          | QCD and color neutrality                                           |
| C     | [Richard E. Taylor Nobel lecture](https://www.nobelprize.org/uploads/2018/06/taylor-lecture.pdf)                          | Deep-inelastic scattering, evidence for constituents               |
| C     | [LHCb exotic particles](https://home.cern/lhcb-discovers-three-new-exotic-particles/)                                     | Nonconventional multiquark arrangements; uncertainty about binding |

## 10. Existing regressions and guardrails

Phase 1's independent CI on main passed all 140 tests ([run](https://github.com/Keshav-Aneja/baymax/actions/runs/53157272507)). The 20-case post-quality-fix deterministic comparison against [Phase 0](phase-0-quality-fixes.json) showed no delta:

| Metric                                                    | Before | After |
| --------------------------------------------------------- | -----: | ----: |
| Essential findings extracted and delivered                |  56/56 | 56/56 |
| Delivered lexical gold findings                           |  56/56 | 56/56 |
| Exact citations                                           |  63/63 | 63/63 |
| Retrieval precision                                       |  60/62 | 60/62 |
| Essential-source recall                                   |  58/58 | 58/58 |
| Questions with retrieved records (not answered questions) |  60/60 | 60/60 |
| Deterministic quality warnings / hard safety violations   |  0 / 0 | 0 / 0 |

These synthetic fixtures and the earlier model-judge run must not be mistaken for the real-world pilot. They remain necessary regression controls. The purpose of this new benchmark is to surface distribution-shift and open-world research failures not captured by the synthetic tests.

Architectural constraints from existing ADRs and rules: feature-oriented modules, typed Effect services, consumer-owned ports; external calls via the dedicated client/service behind the shared HTTP boundary and all model calls via shared AgentClient; separate validators/mappers; no provider calls inside database transactions; isolated, structured tests; additive migrations and documented decisions. Preserve per-user scope, explicit consent, data minimization, rights, bounded requests/tokens/cost, failure isolation, provenance and freshness. No paid calls without authorization, no implicit scheduler search, no treating snippets/titles as evidence, no suppressing or gaming quality metrics.

## 11. Questions for the independent reviewing agent

Please read this report **and the current code**, and prepare an engineering proposal rather than modifying the repository immediately.

1. Which failures originate at acquisition, Layer 2 ranking, Layer 3 retrieval, extraction, gap detection or curation? Which hypotheses are supported by the code and which require ablations? Identify the smallest instrumentation that would localize each failure.
2. What should the contract for a learning objective be? How can Baymax decompose a goal into stable, independently assessable facets while respecting user knowledge, depth, and privacy? Where should the mapping from goal to search query live?
3. How should the system separate discovery references, evidence-bearing documents, and claims? What should be the retrieval/ranking funnel and budget allocation, including candidate recall, semantic reranking, source quality and depth?
4. What is the best practical research loop architecture: deterministic search policy, bounded model-assisted planner, independent research/verification agents, or a hybrid? Explain why, compare complexity, latency, cost, failure recovery and auditability. Avoid an agent for every trivial operation.
5. How should a source-reported assertion become an educationally useful atom? Propose objective-linked evidence and pedagogy validation, sufficient coverage, unknown prerequisites, explicit omissions and a way to return a genuinely useful partial package.
6. How should the system decide when further research is worth the cost? Design explicit stop conditions, information-gain heuristics, no-progress detection and graceful budget exhaustion.
7. Should the fixes precede Phase 2 scholarly graph access, be part of it, or follow it? Identify dependencies and separate small independently measurable increments.
8. Propose a rigorous evaluation protocol: paired replay, live discovery, held-out topics, labeled source relevance/learning level, objective-coverage scoring, human calibration of LLM judges, source/citation safety, performance and cost. Include regression acceptance gates per phase and a strategy for avoiding overfitting to these three examples.

**Requested deliverable:** a prioritized, phased implementation proposal with evidence-backed root-cause analysis, concrete file/package responsibilities, schemas/interfaces, algorithm/model alternatives, tradeoffs, acceptance criteria, test design, estimated complexity and explicit assumptions. Prefer a small controlled experiment before large structural changes. Challenge the candidate solutions in this report and recommend a better approach if justified. Do not rewrite the existing Effect architecture or bypass the safety/rights gates merely to increase the apparent pass rate.
