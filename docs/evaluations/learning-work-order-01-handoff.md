# Learning engine work order 01 — verified baseline and actual decision tracing

**Status:** Implementation and offline evaluation complete; production policy unchanged. Follow-on algorithm changes are work order 02 and later.

- [Proposal](../../Baymax-learning-engine-specs/Baymax-learning-engine-proposal.md) and [work order 01](../../Baymax-learning-engine-specs/01-benchmark-and-loss-tracing.md).
- Base: `fc76561016ab160341d5eddc2b912328cbd72ffd` (the author's original synthetic matrix, controls and diagnosis).
- Evaluated implementation: [a07516ff](https://github.com/Keshav-Aneja/baymax/commit/a07516fffa3b0435ce03039c63550df982f981f4), tree `79415a096943a3f73fd0bbbe195fe56c0251b305`. The locally evaluated commit `27f6e00801f763da95460dab8a3cfcedc3b2f2fb` has the identical tree.
- [Historical diagnosis](learning-engine-diagnosis.md) and [immutable v1 control](learning-synthetic-v1.json) remain unchanged.
- [Trace summary and representative actual trace](learning-synthetic-v1-traced-summary.json). The complete synthetic trace output was written separately under ignored `data/research-evaluation/`, not substituted for the original control; its SHA-256 and reproducible invocation are recorded below.

## Work completed

The submitted commit already implemented the four-topic, seven-arm offline evaluation and all five policy counterexamples. It independently grades exact source spans against required outcomes after the real Fastify/Effect/PostgreSQL run, and reconstructs opportunity and question rankings with diagnostic reads. We independently reran the original Phase 0 and 28-trial controls before changing code.

The remaining gap was **observability at the actual pre-truncation boundaries**, rather than inferring causes solely from later diagnostic queries. Implemented:

1. An optional Effect `DecisionDiagnostics` observer and explicit package-private service port `@baymax/knowledge-opportunity-engine/decision-observer`. Composition-root injection only; no route, environment feature flag, global buffer, persistence migration or automatic logging. Normal runtimes do not install it.
2. Discovery records actual pre-limit rank, final rank, full-text indicator, token coverage, title similarity, lexical/vector scores and cutoff. Scope filtering records exclusion versus capacity truncation.
3. Qualification records the first actual rejection reason or selection; after capacity is filled, remaining candidates are explicitly **not examined**, not mislabeled irrelevant. Existing short-circuit order and eligibility are unchanged.
4. Research retrieval records actual memory/search/seed selection, provenance/duplicate/excluded/capacity reasons and final slots. An unevaluated seed's evidence availability is unknown rather than false. No additional source/network or database read is performed for tracing.
5. Test-owned buffering is bounded and fails the evaluation if incomplete. Strict trace validation rejects unknown/raw-text fields, malformed ranks and overflow. Replay reports map opaque document IDs to synthetic fixture IDs only after execution; the measured trace is snapshotted **before** reconstructed diagnostic reads. Trace batches retain actual service emission order; concurrent question batches may interleave and are not assigned invented question IDs.
6. Comparisons now check the full paired selection and unique, valid outcome/disposition labels before execution, reject reused output paths, report stage/disposition changes as well as gained/lost findings, and include answerable coverage with undefined denominators, disposition counts, citation counts, trace version, Git tree and clean-state manifest. Original dataset and outcome metric versions/digest are preserved.

Relevant files: [decision observer port](../../packages/knowledge-opportunity-engine/src/ports/decision-observer.ts), [discovery](../../packages/knowledge-opportunity-engine/src/modules/discovery/discovery.service.ts), [qualification](../../packages/knowledge-opportunity-engine/src/modules/opportunities/opportunity-qualification.service.ts), [research retrieval](../../apps/backend/src/modules/research-curation/adapters/research-retrieval.service.ts), [trace validator](../../tests/support/research-evaluation/learning.trace.ts), [runner](../../tests/support/research-evaluation/learning.runner.ts), [report](../../tests/support/research-evaluation/learning.report.ts).

ADRs 0020–0024 and the existing Effect/feature/port architecture govern this work. No decision in an earlier ADR is superseded. No changed HTTP contracts, SQL schema, provider rules, retrieval weights, evidence eligibility, budget allocation, learner-facing UI or handoff semantics. No live/model/paid calls.

## Paired measured results

Both pre-edit controls and the post-edit controls reproduce the baseline. For the 28 synthetic trials, **0 gained/lost outcomes, 0 earliest-stage changes, and 0 disposition changes**. Across 119 required-outcome instances, 35 were delivered, 45 lost at retrieval, and 39 lacked available rubric support in the authorized corpus. 61/61 independently evaluated references are valid. This is a loss-tracing baseline, not an algorithm improvement.

| Arm (4 topics, 60 minutes each) | Fully delivered /17 | Macro coverage | Ready /4 | Metadata slots | Repeated slots |
| ------------------------------- | ------------------: | -------------: | -------: | -------------: | -------------: |
| Seed                            |                  13 |         81.67% |        4 |           0/45 |          29/45 |
| Seed + leads                    |                   2 |            10% |        1 |          44/48 |          29/48 |
| Seed + specialist abstracts     |                   5 |            45% |        4 |           0/48 |          32/48 |
| Seed + both                     |                   2 |            10% |        3 |          34/48 |          27/48 |
| Warm default                    |                  13 |         81.67% |        4 |           0/45 |          29/45 |
| Cold legacy                     |                   0 |             0% |        0 |          36/36 |          23/36 |
| Cold gateway                    |                   0 |             0% |        2 |          26/36 |          21/36 |

Metadata and repeated slots overlap. Cold arms intentionally omit essentials; they test absence/false readiness, not real provider relevance. Macro averages give each topic equal weight, so they differ from pooled outcome percentages. No verified learning outcome study or independent blinded usefulness judgments have been performed.

### What the actual trace now establishes

In 28 trials the observer recorded 306 actual batches and 2,097 decision entries: 114 discovery rank, 78 scope, 36 opportunity qualification, 78 research retrieval batches. The quarks forced-augmentation case supplies the clearest counterexample:

- The foundational definition is present with usable text. Discovery ranked it seventh out of the bounded opportunity pool (score 0.3646875); qualification has five slots and did not examine it. The trace does **not** claim the definition failed eligibility.
- The three actual research scope ranking passes put that document at ranks **14, 15 and 13** before truncating to four slots. All three excluded it on capacity, not absence of source text. The historical after-the-fact reconstruction gave 14, 15 and 14; exact live-in-process observation is stronger.
- Actual returned slots match the persisted question results. The same run takes seven metadata-only slots and repeated specialist text; its two advanced selected claims still give zero of five rubric outcomes and a ready handoff. This confirms the distinction between evidence-slot competition and educational false readiness.
- Removing metadata alone does not recover essential quark or inference learning outcomes in the existing specialist-only arm. Work order 02 must measure its intervention, not assume filtering yields all gains. Targeted questions and coverage remain needed.

## Original three-topic acquired-response replay

The original restricted evaluation workspace contains the six captured responses described in [the Phase 1 real-world report](phase-1-real-world-benchmark.md). All passed their published SHA-256 checks and exact decoded URL parameter checks. Using the same original notes and captured bodies, the new observer was enabled in a separate disposable replay of all nine historical topic/arm executions (legacy cold, gateway cold, gateway augmented).

**9/9 identical** compared with the prior report: number of persisted documents and qualified opportunities, all selected statements and their cited URLs (in order), each handoff readiness, and estimated minutes. All six response bodies were reused locally; no external request or model invocation. The replay report and provider bodies remain private and ignored, not included in this public repository. This result establishes non-interference, not a fresh search-quality benchmark.

## Verification and reproducibility

- Runtime: Node 24.24.0, ICU and exact dataset digest in the trace summary. Actual system clock, isolated owner/schema; clocks are reported, not assumed fixed across environments. The separate policy control has a fixed clock.
- Focused learning/trace suite: **14/14 passed**, including observer on/off identical outputs, trace-vs-persisted retrieval agreement, cross-owner/independent-runtime isolation, and strict validation.
- `npm run check`: passed, including formatting, typed lint, architecture (330 source modules), test typecheck, 50 unit and 76 integration tests, all 17 Turbo tasks.
- Phase 0 regression: all 20 cases reproduce 56/56 essential deliveries, 63/63 exact citations, 58/58 essential-source recall, 60/62 retrieval precision, 60/60 question-record retrieval, and zero quality/safety deltas.
- `npm run smoke`: passed startup, scheduler, graceful shutdown and restart.
- Browser verification: **28/28 passed** locally on desktop and mobile. [Foundation checks](https://github.com/Keshav-Aneja/baymax/actions/runs/53178810520) passed the independent hosted check, smoke and E2E gates as well.

Use a disposable PostgreSQL 17 + pgvector database only. The local report below has SHA-256 `8a397fcdf9090fdcb52b7868649adf9aaad62c361e1d9876d8b14c5ea3d3e9cd`; elapsed times and Git commit metadata can differ, so reproducibility requires matching tree/digest and normalized outcomes, not byte-identical reports.

```sh
# Set BAYMAX_TEST_DATABASE_URL to an authorized disposable database.
node --import tsx scripts/evaluate-research.mts --baseline docs/evaluations/phase-0-quality-fixes.json --output data/research-evaluation/phase0-recheck.json
node --import tsx scripts/evaluate-learning.mts --baseline docs/evaluations/learning-synthetic-v1.json --output data/research-evaluation/learning-traced-recheck.json
node --import tsx --test tests/unit/research-evaluation/learning-*.test.ts tests/integration/research-evaluation/learning-*.test.ts
npm run check
npm run smoke
npm run test:e2e
```

The original author ran the follow-up intent-only, insertion-order and short-budget diagnostics (documented in the historical diagnosis); the post-observer paired matrix independently reran the 28 default trials and focused counterexamples. Full held-out human calibration and product usefulness targets are **not measured** yet. Actual scope/retrieval trace records bounded observed pools, not records discarded inside a database full-text fetch before returning its requested limit. Fixed-opportunity and joint filtering ablations are inputs to work order 02; do not represent the current trace as causally identifying unobserved losses.

## Next work order

[Work order 02: evidence slots and stable selection](../../Baymax-learning-engine-specs/02-evidence-slots-and-stable-selection.md) is the next algorithm experiment. Run the 2×2 evidence-filter treatment across Layer 2/3, then isolate unique-version allocation, reserve targeted follow-up capacity and test stable content-based tie-breaks. Use the same 28 rows, request keys and budgets with this trace; compare delivered essential sets and report any intentional decline transparently. Preserve every historical report, owner/scope/rights constraints, default behavior until approved, and Phase 0 guardrails.

Rollback for this order is removal of optional observer wiring and new evaluation-only reporting; no migration or stored application state needs reversal. Do not enable new providers or start objective/learner rollout as part of this order.
