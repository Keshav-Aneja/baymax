# Baymax learning engine | Initial diagnosis

**Decision for the next implementation** — Protect evidence slots and target the missing relationship in each question. Apply both changes before expanding search. Add a coverage check that can withhold an incomplete recommendation even when every citation is valid.

Measured on the code at `93f70f7` plus this offline harness. Research and recommendation policies were unchanged. The [original pilot](phase-1-real-world-benchmark.md) used private responses and notes unavailable in this checkout. This is a **new synthetic stress test** exercising real Fastify, Effect, PostgreSQL 17 and pgvector, with public provider responses replaced by strict, in-memory fixtures. It establishes reachable failure modes and their locations. It cannot estimate how common they are among actual learners.

## What failed

On four seeded goals, Baymax delivered **13 of 17** independently specified outcomes. After forcing in both title-only references and specialist abstracts it delivered **2 of 17**. The 11 previously delivered outcomes that disappeared all lost their required source text at research retrieval. Every one of those outcomes still had supporting material in the corpus. The normal warm path made zero external requests and retained the original 13.

| 60-minute condition | Quarks /5 | Inference /6 | Verification /5 | Queue /1 | Ready /4 | Metadata slots | Repeated version slots |
|---|---:|---:|---:|---:|---:|---:|---:|
| Seed notes | 4 | 4 | 4 | 1 | 4 | 0/45 | 29/45 |
| Seeds plus title-only leads | 0 | 0 | 2 | 0 | 1 | 44/48 | 29/48 |
| Seeds plus specialist abstracts | 0 | 0 | 4 | 1 | 4 | 0/48 | 32/48 |
| Seeds plus both | 0 | 0 | 2 | 0 | 3 | 34/48 | 27/48 |
| Normal warm discovery | 4 | 4 | 4 | 1 | 4 | 0/45 | 29/45 |
| Cold legacy Crossref | 0 | 0 | 0 | 0 | 0 | 36/36 | 23/36 |
| Cold gateway | 0 | 0 | 0 | 0 | 2 | 26/36 | 21/36 |

A slot is one returned document in one initial question. Metadata slots and repeated slots overlap. A repeat is any slot after the first for the same document version in that run. Cold verification qualified no opportunity, contributing zero slots and zero delivered outcomes. The verification arXiv replay intentionally returned no papers, so its abstract-only arm is an empty addition. The cold arms deliberately lack essential source spans. They test appropriate abstention, not how well a real search engine finds introductory content.

Across 28 main trials, 18 handoffs were ready. Of those, 15 lacked at least one rubric outcome, including one intentionally unavailable stopping criterion in the verification case. This counts **incomplete ready packages under a full-goal rubric**, not 15 equally harmful failures. It includes useful partial explanations. The system has no explicit session promise yet. The independent provenance audit passed all 61 evaluated references. The separate 20-case Phase 0 control retained 56/56 essential extractions and deliveries, 63/63 exact citations and 60/62 retrieval precision with no metric change.

## The quarks trace

The augmented corpus contained six introductory notes, six title-only records and four advanced abstracts. The learner goal asked for fundamentals, flavor, color, confinement and evidence. Three research questions received four slots each.

| Question | Returned in order | Rank of definition in reconstructed pool |
|---|---|---:|
| Mechanism | lead-5, paper-2, lead-1, lead-3 | 14 |
| Evidence | paper-3, lead-2, lead-5, paper-2 | 15 |
| Trade-offs | paper-3, lead-5, paper-2, lead-1 | 14 |

Seven of twelve slots carried no usable description. The remaining five were repeated visits to two distinct specialist papers. The run spent all twelve document units in three of five allowed iterations. It selected two advanced atoms, reported zero unresolved claims and zero question-specific gaps, and passed the handoff. The definition was present and did not reach extraction. The final decision therefore requires two independent repairs.

1. **Select better evidence.** In the abstract-only condition, removing every title-only lead still left all three questions drawing from the same four papers. All twelve slots had text and eight repeated a previous version. The best introductory result for each query was below the four-result limit. Filtering leads alone cannot fix this case.
2. **Check the promise.** A mixing result could be useful to a specialist. For this introductory objective it established none of the five required outcomes. Existing relevance and provenance gates did not reject it. A separate single-sentence policy control also cleared all three generic questions. The unrelated transport control failed them.

## What the controls ruled out

- **Run choice alone.** In the combined condition exploration outranked the learning-plan opportunity for quarks (0.640 vs 0.633), inference (0.640 vs 0.630) and queues (0.640 vs 0.636). Repeating seed, specialist and combined arms with exploration set to zero forced the learning-plan route. All 12 paired cases retained the same question selections and outcome stages. Correcting that priority alone would not have recovered the missing instruction in these cases.
- **Source insertion order alone.** Reversing manual import and provider item order in eight 60-minute seed and combined trials changed no scored outcome stage.
- **Selection stability.** Changing only the request key in 16 paired six- and fifteen-minute trials changed the delivered outcome set in seven. For six-minute seeded quarks the first request taught charge and the second experimental evidence. Neither taught the definition. The isolated two-statement control varied only run ID across 100 IDs and selected the definition 47 times and the mixing detail 53 times, in both sentence orders. The selection is deterministic for a given ID. These counts are not an error probability.
- **Budget versus difficulty.** The same supported sentence received introductory/2 minutes, intermediate/4 minutes or technical/6 minutes solely from the research tier. On short seeded trials the trace separates material never retrieved from eligible material deferred for time. Increasing learning time cannot rescue missing evidence.
- **Goal preservation.** A simultaneous focus replaced the explicit goal in the discovery intent. The brief recovered the active goal later. This was isolated in a policy test and is not attributed to the four end-to-end cases.

## Earliest observable loss and next work

| Evidence | First action | Acceptance test |
|---|---|---|
| 34/48 combined retrieval slots contained only metadata | Apply evidence eligibility before final truncation everywhere, refill from a bounded pool and keep discovery leads available separately. | Zero lead occupancy across search, candidates, memory and follow-up. Measure the four Layer 2/Layer 3 filter combinations independently. |
| 32/48 repeated slots even with specialist text only | Coordinate unique version allocation across questions and protect both documents and iterations for repair. | A 12/5 deep run can investigate a missing criterion after three full initial questions. No charge twice for a reused version. |
| All quark and inference essentials lost even without leads | Generate private questions for definitions, relations and evidence. Rank for the relevant relation and level. | A capacity explanation outranks cache reuse alone. A definition outranks a mixing mention for a beginner. Reverse the target for a prepared specialist. |
| Ready despite no coverage | Freeze a scope before retrieval and independently recompute coverage from selected evidence. | Mixing-only is blocked for the introductory task. An independently useful narrower lesson may be offered explicitly as partial. A fully supported positive control still passes. |
| Different first outcomes for identical learning inputs | Replace run-dependent tie breaks and score coherent groups against the learner's available minutes. | The same first outcome across request IDs and source order. A new learner gets the definition before an extension. |
| Stopping criteria absent even in seeded verification | Preserve a specific missing-evidence action. | No invented retry limit and no claim that all objectives were answered. |

The evidence supports prioritizing local retrieval, objective tracking and handoff checks. It does not establish the benefit of embeddings, a paid planner, a new provider or a learner-facing rewrite. A model judge cannot restore a passage excluded before extraction. Test those optional capabilities separately after the controlled repairs.

## Reproduce and audit

Use Node 24+, installed workspace dependencies and `BAYMAX_TEST_DATABASE_URL` for disposable PostgreSQL + pgvector only. The runner creates and drops a unique schema for each case. No OpenCode key is needed. Use a unique output path each time. The direct Node form below also works in Windows PowerShell where npm argument forwarding can differ.

```powershell
node --import tsx scripts/evaluate-research.mts --baseline docs/evaluations/phase-0-quality-fixes.json
node --import tsx scripts/evaluate-learning.mts --baseline docs/evaluations/learning-synthetic-v1.json
node --import tsx scripts/evaluate-learning.mts --intent-only --arm seed --arm seed-plus-advanced --arm seed-plus-both
node --import tsx scripts/evaluate-learning.mts --reverse --arm seed --arm seed-plus-both
node --import tsx scripts/evaluate-learning.mts --arm seed --arm seed-plus-both --minutes 6 --minutes 15
node --import tsx scripts/evaluate-learning.mts --arm seed --arm seed-plus-both --minutes 6 --minutes 15 --request-key alternative
```

The default `npm run eval:learning` runs the 28-case matrix. Use `--case quarks` for one goal. The complete analysis uses 80 case/arm trials (28 main, 12 intent-only, 8 order reversal and 32 short-budget). They share four authored scenarios. The [frozen main report](learning-synthetic-v1.json) contains the original ranks, returned slots, source-level trace, claim omission reasons, evidence offsets, outcome paths, exact reference counts and elapsed time. See [cases](../../tests/support/research-evaluation/learning-cases.ts), [runner](../../tests/support/research-evaluation/learning.runner.ts), [scorer](../../tests/support/research-evaluation/learning.scoring.ts) and [policy controls](../../tests/unit/research-evaluation/learning-controls.test.ts).

- Each case registered one concept with aliases, high interest and a mastery objective. No prior mastery was seeded in the matrix. Requested 25 document units and 8 iterations, one run, maximum ten discovery queries, no models and no paid or live provider calls. Synthetic responses pass through the existing connectors, validators, quota ledger and ingestion. A missing or changed replay key fails closed.
- Hidden labels map each essential to one or more sets of exact, scoped version-1 description spans. All spans in one set must survive. Either copy can supply the queue outcome. Confinement requires both the mediator and binding statements. No supplied span can satisfy the verification stopping criterion. The runner never receives rubric labels. This is a lexical fixture audit. Open-world paraphrases require independent review and new labels.
- Source presence, question results, claims, atoms, selected items, and actual ready handoffs are distinct. A document omitted from the opportunity shortlist may still be retrieved from the corpus. Accordingly the scorer records shortlist and run choice as separate diagnostics. A retrieval loss means the source failed to reach any observed investigation path. It does not infer which ranking feature caused that loss. First-loss attribution beyond the persisted artifacts remains conditional. Follow-ups with no passages are not counted in initial slots.
- Pool ranks are diagnostic reads made after the measured run with the original query and limits, on the unchanged isolated corpus. They are not an instrumented production event stream. The matrix uses system time and fixed preference-event timestamps. Request keys and semantic results are paired independently of timestamps, generated IDs and total elapsed time. The integration tests exercise rejected replay, corrupted spans, no opportunity and duplicate-source handling. Timing is local and includes concurrent work. Do not treat it as service performance.
- No private pilot bodies, independent subject-matter audit, calibrated learner histories, model evaluation, live acquisition, held-out generalization or retention study are claimed. Production policy changes and their ablations belong to the next work orders.
