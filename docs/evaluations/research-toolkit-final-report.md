# Baymax Research Toolkit — consolidated phase 5–7 comparison

The work advances the research engine by isolating three different dimensions: source discovery, verification/reuse, and route selection/safety. These metrics are not additive and must not be presented as a single percentage improvement in learning.

| Phase                          | Improvement                                                |  Before |   After | Interpretation                                                                                             |
| ------------------------------ | ---------------------------------------------------------- | ------: | ------: | ---------------------------------------------------------------------------------------------------------- |
| 5 — capability routing         | Relevant source discovery, three matched topics            |     4/6 |     6/6 | +50% relative source yield at the same six HTTP fixture calls                                              |
| 5 — evidence access            | Candidate source-text documents                            |       0 |       1 | Quarks gained a source-provided abstract; metadata is still not evidence                                   |
| 6 — verification               | Correct relationship/abstention on six synthetic decisions |     3/6 |     6/6 | +50 percentage points for the grounding policy with purpose-written semantic outputs, **not LLM accuracy** |
| 6 — actual client fixture      | Supported source relationships                             |     2/4 |     4/4 | +50 points with a simulated semantic response; one reserved model call                                     |
| 6 — repeated verification      | Fresh comparisons on identical current evidence            |       2 |       0 | 100% fewer repeated comparisons; current source/rights checks still run                                    |
| 7 — 100-task planner challenge | Desired capability coverage                                | 114/165 | 165/165 | +30.91 points; full plan labels 64/100 → 100/100                                                           |
| 7 — 22 held-out tasks          | Desired capability coverage                                |   29/36 |   36/36 | +19.44 points; complete plans 17 → 22                                                                      |
| 7 — DB lineage lookup          | Origin queries for 50 ranked resources                     |      50 |       1 | 98% fewer query round trips, exactly identical output                                                      |
| 7 — validation dependency      | Known runtime dependency advisory count                    |  1 high |       0 | Patched Zod version and bounded adversarial input regression                                               |

Phase 5 topic breakdown: AI verification 2→2 (unchanged), inference engineering 1→2, quarks 1→2. Phase 7 uses 183 planned calls versus 154 before tuning and 200 fixed calls; coverage gains require some additional requests compared to the overly sparse Phase 6 planner, while still using 8.5% fewer than the fixed baseline. None of these are live provider relevance scores.

## What is still unresolved

The frozen default learning pipeline uses no new provider/model opt-ins. Its 28-case deterministic coverage is 69/119 technical outcomes (61.07% macro), 116/116 valid citations and 113 charged versions. This was already the Phase 4 baseline. The three-topic full-text intervention remains 0/9→8/9 exact essential findings when authorized source text is supplied. We cannot infer improved real-user learning or retention from the route labels, even if all label tests pass.

Independent evaluation is implemented with the existing main-only OpenCode Go guard: `scope=toolkit` scores blinded fixed/routed plans on the 22 holdout objectives and three matched actual pipeline module fixtures for coverage, entailment, relevance and clarity. The candidate has not been independently scored with the actual model. No main merge, external provider activation or paid request is implicit. A clean runtime audit does not guarantee that all security risks have been eliminated.

## Recommended next acceptance gate

1. Review and merge the cumulative candidate after hosted checks pass.
2. Run the existing independent semantic evaluator once on the reviewed revision with the previously authorized Go allowance.
3. Create a permission-safe blind evaluation corpus of real original source text across unfamiliar topics, compare the actual delivered learning modules and cost/latency.
4. Measure user-facing quiz transfer, delayed recall, and time-to-understanding instead of crediting tool count.

Phase-specific reports: [Phase 5](research-toolkit-phase-5-report.md), [Phase 6](research-toolkit-phase-6-report.md), [Phase 7](research-toolkit-phase-7-report.md).

## Verification and reproducibility

Phase 5 passed 241 tests; Phase 6 passed 249; Phase 7 passed 254 (106 unit, 118 PostgreSQL integration, 30 desktop/mobile). All 100 synthetic routing tasks were replayed under every single-provider ablation, and all measured frozen regression paths match the prior phases. Machine-readable results: [Phase 5](research-toolkit-phase-5-summary.json), [Phase 6](research-toolkit-phase-6-summary.json), [Phase 7](research-toolkit-phase-7-summary.json), [100-task per-case comparison](research-toolkit-phase-7-routing-comparison.json).
