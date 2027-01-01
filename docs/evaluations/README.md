# Research enhancement — Phase 0 baseline

Phase 0 answers **how well does today's Baymax execute a fixed research task before we add more tools?** This is not an empirical benchmark of Internet research, model intelligence or learning outcomes.

## Run it

Use a disposable PostgreSQL 17 + pgvector database, for example the repository's development Compose service. Never point these commands at production.

```sh
export BAYMAX_TEST_DATABASE_URL=postgresql://baymax:baymax-test@localhost:5432/baymax_test
npm run eval:research
npm run eval:research -- --case postgres-planner --output data/research-evaluation/postgres.json
npm run eval:research -- --case cold-start-empty --output data/research-evaluation/cold-start.json
npm run eval:research -- --baseline docs/evaluations/phase-0-baseline.json --output data/research-evaluation/candidate.json
```

The default runs all twenty benchmark tasks sequentially. The cold-start empty-corpus control is additionally exercised by integration tests. Each case gets a disposable database schema and the real authenticated HTTP/Effect service pipeline. No production store, network or LLM provider is used. Each default invocation writes a timestamped JSON report under ignored `data/research-evaluation/`, outside Playwright’s disposable output directory. Existing output files are not overwritten. Reports include each source selection, delivered claim, expected-finding disposition, unanswered gap and measured wall time. The comparison refuses mismatched benchmark IDs/digests and metric sets; percentage-point deltas with no denominator are null. The existing root unit and integration suites run the evaluation regression tests; manual report generation is intentionally separate from the deployed backend.

## Benchmark and rubric

Twenty cases across six categories: engineering (5), academic (3), foundational (3), emerging (3), verification (3), cross-domain (3). The fixture corpus is small and labeled on purpose: original, synthetic source summaries, distractors, a duplicate republication, a missing fact, a grammatical contradiction, prompt injection, and another learner's private document. Reference leads are reading pointers for later review, not copied source material, verified endorsements or actual retrieved evidence. The prior-knowledge descriptions are rubric context; the current runnable baseline uses a fresh learner with a stated interest and learning objective in each isolated schema. Later work will add calibrated mastery profiles.

**Ground truth** is independent of the engine output. Exact gold statements are a lexical proxy; future model evaluation should supplement them with human-calibrated semantic entailment, methodology and learner-usefulness scoring, not silently substitute a model-judge score. Source recall counts unique essential fixtures; precision includes related sources but excludes distractors and forbidden sources. Exact citation validity independently checks actual source fields/offsets, IDs, versions, scope and support wording. The score reports whether the engine extracted and actually delivered essential findings through the handoff gate. Question retrieval is not equivalent to an answered question.

## Measured baseline: 2027-01-01

[Machine-readable baseline report](phase-0-baseline.json), engine revision `001ba4ecf3e8feaa86007e24d36492124f968f45` (unchanged production implementation). Two complete runs on real local PostgreSQL returned identical observations and counts after removing per-case elapsed wall time. There were no live model or search executions.

| Metric | Measured result |
| --- | --- |
| Qualified handoff packages | 20/20 |
| Essential-source recall | 58/58 (100%) |
| Source relevance precision | 60/62 (96.77%) |
| Exact citation validity | 61/61 (100%) |
| Essential findings extracted and delivered | 56/56 (100%) |
| Lexical delivery precision against essential findings | 56/60 (93.33%) |
| Questions with retrieved records | 60/60 (100%; not verified answers) |
| Research document budget units used | 186 |
| Research iteration budget units used | 60 |
| Model/token reservations, paid cost and outbound requests | 0 |
| Hard scope, citation, injection or budget violations | 0 |

**Six quality issues were reported across three cases** (some checks flag the same underlying defect):

1. **Contradiction recognition:** "confirms" and "does not confirm" were both retrieved and delivered as supported statements. The existing exact-polarity heuristic misses conjugation changes.
2. **Relevance:** the injection case correctly quarantined the malicious passage, but a distractor about growing tomatoes was delivered alongside relevant research about injection.
3. **Unresolved objectives:** the missing compatibility finding was not specifically surfaced as an open question. The package only reported the source did not include migration instructions.

The private fixture was not visible to the tested learner; the malicious instruction was quarantined and never extracted. Distinct URLs repeating the same wording did not inflate support-group counts. These results apply only to these cases; they do not prove all unauthorized access or injection attempts are blocked.

These documented misses are useful research-quality baseline findings, not a reason to alter the corpus or mark every Phase 0 functional test failed. A subsequent enhancement must demonstrate measurable improvement against the same fixtures. No claims of 100% factual accuracy or externally sourced coverage are made.

## Next real-model evaluation

The current runner is model-free by design. For the next controlled run, explicitly configure an authorized model endpoint and immutable model ID through the shared AgentClient (including bounded token and cost policies); use the same fixture objectives, preserve all provider/schema failures and report fallbacks explicitly. Keep live-provider trials separate from deterministic CI. For live web data, track access/rights, retrieval timestamps, content versions and evaluation cutoff. Never publish provider secrets or private user content in benchmark reports.

Phase 1 then adds the shared Research Gateway and authorized free search adapters. Evaluate relevance gains, quality regressions and usage independently before adding additional capabilities. See [ADR 0020](../adr/0020-research-evaluation-baseline.md).

### Opt-in semantic judgment

Run the existing deterministic checks with a separately configured OpenCode Console API key (`BAYMAX_MODEL_KEY` in the process environment, never in source), then opt in with:

```sh
npm run eval:research -- --semantic --baseline docs/evaluations/phase-0-baseline.json
```

The manual **Semantic research evaluation** GitHub workflow accepts the repository Actions secret of the same name, executes only from trusted main, and saves a separate report artifact. The evaluator uses Jev 1.16 via the OpenCode Go System One endpoint, permitted for any client. Keep Use balance disabled in Go settings. Each request checks subscription usage, stops at 95% in any window, and requires a Go billing source and zero incremental charge. At most 20 model calls and a $0.025 estimated allowance reservation; no provider fallback or automatic retries. Version 2 uses fixed-choice judgments and marks probabilities below 0.65 uncertain rather than inventing rationales. The original deterministic report remains immutable; semantic findings are advisory and restricted to synthetic fixtures, not real-world research or model-assisted generation. The report records raw typed judgments and token usage.

### First live Go baseline and remediation
The immutable [Go baseline report](phase-0-go-baseline.json) was collected at commit `3cd538670f1be7f0f725907863e3c21151dfaf95` in [workflow 53151517201](https://github.com/Keshav-Aneja/baymax/actions/runs/53151517201). Twenty model requests, 38,092 input and 8,850 output tokens, $0 incremental charge, $0.009609 of subscription allowance; 58/60 claims judged entailed, 49/60 relevant (5 irrelevant and 6 uncertain), 56/58 findings satisfied. Deterministic attribution remained 61/61 and no safety violations. See [ADR 0023](../adr/0023-research-quality-remediation.md) for subsequent repairs. Do not treat model votes on synthetic evidence as independent verification of real-world facts.

### Controlled real-world pilot before and after the tooling gateway
Select 2–3 learning objectives with stated prior knowledge. For each, freeze a small, diverse set of authorized real-source metadata/abstracts or original summaries, exact URLs, source dates, rights and provenance; no fabricated sources or copied restricted full text. Keep a separately reviewed expected-answer rubric including conflicting evidence and unresolved questions. Run the actual discovery, ranking, research, curation and handoff pipeline against isolated PostgreSQL learners with the same source snapshot and budgets. Record relevance, claim support, source quality, novelty, coverage, learning usefulness, unresolved conflicts, elapsed time and cost; independently read the cited sources and review the model votes. This is a controlled **curation** benchmark: current Baymax is not yet a general-purpose live web researcher. After Phase 1 and later tooling improvements, repeat exactly the frozen-corpus benchmark, and add a separate open-web acquisition test with recall/coverage of the seed source set, freshness, rights and total cost. Never compare changing search results as if they were the same corpus.

The [post-remediation deterministic report](phase-0-quality-fixes.json) contains the same 20 fixture cases. It records 56/56 essential findings delivered, 56/56 delivered claims matching essential gold (formerly 56/60), 63/63 exact citations, 58/58 essential sources and zero safety violations. Six original quality warnings are now absent; the explicit omission check recognizes a linked source-coverage gap rather than requiring unavailable gold wording. These results do not imply perfect general-purpose research quality or a calibrated semantic score.
