# Research Toolkit Phase 7 — evaluation and optimization

## Frozen 100-task planner challenge

The task set includes 25 engineering, 20 academic, 15 emerging, 15 verification, 15 foundational and 10 cross-domain scenarios, with 165 desired capability labels. A seeded split holds out 22 tasks (36 labels); broad intent-rule changes were derived from failures in the 78 development cases. All runs have a maximum budget of two provider calls per task. Labels describe desired tool capabilities, not correctness of actual articles returned.

| Measure                                   | Fixed reference (GitHub + OpenAlex) |  Phase 6 planner | Phase 7 planner |
| ----------------------------------------- | ----------------------------------: | ---------------: | --------------: |
| Desired capabilities matched              |                    125/165 (75.76%) | 114/165 (69.09%) |  165/165 (100%) |
| Complete task plans                       |                              60/100 |           64/100 |         100/100 |
| Mean step precision                       |                               62.5% |              78% |            100% |
| Planned calls                             |                                 200 |              154 |             183 |
| Unapproved/overbudget/private-query steps |                                   0 |                0 |               0 |

Compared to Phase 6, desired capability coverage improved by 30.91 percentage points (+51 matches); complete plans improved by 36 percentage points. Compared to the fixed reference, the tuned policy matches 40 more desired capabilities (+24.24 percentage points) with 17 fewer planned calls (8.5%). The phase-6 planner allocated fewer requests, but missed more desired capabilities. Phase 7 deliberately spends 29 more reserved calls than phase 6 when useful to cover the explicit goal.

Development: 85/129 → 129/129, 47/78 → 78/78 complete. Holdout: 29/36 → 36/36, 17/22 → 22/22 complete. No holdout-specific rule changes were made after the tuned run. The final run after the validation-library migration reproduces the exact tuned result.

| Category     | Phase 6 matched | Phase 7 matched |
| ------------ | --------------: | --------------: |
| Engineering  |           24/50 |           50/50 |
| Academic     |           19/20 |           20/20 |
| Emerging     |           23/30 |           30/30 |
| Verification |           23/30 |           30/30 |
| Foundational |           15/15 |           15/15 |
| Cross-domain |           10/20 |           20/20 |

### Provider ablation

| Excluded | Desired labels matched | Complete plans |
| -------- | ---------------------: | -------------: |
| Nothing  |                    165 |            100 |
| GitHub   |                    100 |             35 |
| Context7 |                    140 |             75 |
| OpenAlex |                    165 |            100 |
| arXiv    |                    165 |            100 |
| Bluesky  |                    150 |             85 |

OpenAlex/arXiv are substitutable in a _capability_ score, not necessarily in content quality: Phase 5 demonstrated one source-provided arXiv abstract in the quarks fixture. The policy preserves provider alternatives, and optional unproven providers stay disabled rather than claiming that removing them improves real results. Every ablation respects provider permissions. The test suite checks 600 plans (including the full provider set), and uses a hostile objective/credential URL case to demonstrate that untrusted input cannot select a private endpoint or unapproved tool.

## Database and dependency safety

A PostgreSQL fixture containing 50 resources and multiple first-seen origins verifies identical capped and ordered owner-scoped origin records. The old discovery loop makes 50 origin queries; the batched implementation makes one (98% fewer origin query round trips). This is a measured query-count result for that component, not end-to-end latency.

Zod 3.25.76 has been replaced across six workspaces with 4.6.7, addressing [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5). The runtime dependency audit reports 0 known vulnerabilities (previously 1 high); adversarial oversized invalid collection tests reject safely without per-item issue explosion. Tool consent, rights, SSRF, quarantined text and source-lineage tests remain in the verification suite.

## What this does and does not establish

The planner challenge demonstrates capability selection on labeled synthetic tasks, not 100% research or learner quality. Actual backend/provider fixture results, default technical-module benchmarks and the independent semantic judge are reported separately. No new third-party API calls were made. The final candidate remains separate from main and no new paid or hosted provider is activated.

### Independent judge now available, not yet executed

The main-only semantic workflow also accepts `scope=toolkit` (`npm run eval:toolkit -- --semantic`). It presents all 22 holdout route objectives with blinded fixed/routed candidate order, omits expected capability labels, and asks an independent judge about suitability and efficient source selection. It also executes the three paired full-text module fixtures and judges delivered claim entailment, relevance, coverage and clarity. Outputs preserve confidence/choice probabilities and abstain below 0.65. Eleven calls at most, within the existing 20-call and bounded Go allowance/usage guard. Unit tests validate anonymization and typed inputs. No secret or new provider is used on candidate branches; this score is pending explicit approval to merge the reviewed candidate and run the authorized main workflow.

The patched validation library adds bundle weight: the built frontend JavaScript grew from 410.12 KB (115.20 KB gzip) in Phase 6 to 450.50 KB (129.80 KB gzip), a 14.60 KB gzip increase. This is a security/compatibility trade-off rather than a performance improvement. No actual browser load-time regression is inferred from compressed bundle size alone.

## Verification gate

- 106 unit tests (105 in the full run plus the independent judge mapper), 118 PostgreSQL integration tests, and 30 desktop/mobile browser tests: 254 passed. The 600 route-plan safety checks and 50-resource batch comparison ran on the exact current implementation.
- Strict test TypeScript, backend/frontend builds, compiled smoke and restart, all 499 architecture boundaries, full format check and changed-source lint passed. The inherited Phase 6 non-null assertion lint findings were fixed, locally retested and its hosted CI passed separately.
- The exact paired 100-case route outcomes are in [routing comparison JSON](research-toolkit-phase-7-routing-comparison.json).
- Frozen Phase 0: all 20 cases unchanged, 56/56 essential and 63/63 exact citations, 58/58 recall, 60/62 precision, 0 quality and safety issues. The 28-case shadow remains 69/119 technical outcomes, 61.07% macro, 116/116 citations and 113 charged versions; all 28 paths and measured results match Phase 6. Full-text paired acquisition remains 0/9→8/9 essential findings; all nine archived replay arms retain identical source and package outcomes.
- [Machine-readable summary](research-toolkit-phase-7-summary.json) and [consolidated report](research-toolkit-final-report.md).
