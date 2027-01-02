# Baymax curriculum quality: matched before/after evidence (work in progress)

This report tracks meaningful **learner-facing** differences, not model judge confidence, test count, citation count, or claimed human mastery. The final release assessment remains open. All observed candidates and research comparisons use actual model outputs or actual authorized source material; no synthetic LLM outputs substitute for the quality evaluation.

## 1. Curriculum value, same initial goal and budget

Matched broad request: learn inference engineering; experienced software/systems learner without assumed ML internals mastery; two-week initial window, six study days/week, 135 minutes/day. Later advanced topics intentionally deferred. Independent 0–2 rubric per criterion (0 absent, 1 partial, 2 concrete and actionable) assesses what the plan actually teaches or asks the learner to demonstrate.

| Criterion | Standalone Flash | Standalone Pro | First Baymax | Expert early baseline | Compact v3 | Deeper v3 |
|---|---:|---:|---:|---:|---:|---:|
| Reproducible real baseline | 2 | 1 | 0 | 1 | 1 | 1 |
| Phase-aware measurement | 1 | 1 | 0 | 0 | 1 | 1 |
| Interpretation of observations | 2 | 1 | 0 | 0 | 1 | 2 |
| Tensor axes and math | 0 | 0 | 2 | 2 | 2 | 2 |
| Tokens, logits, generation | 1 | 1 | 1 | 1 | 1 | 2 |
| Causal attention bridge | 0 | 0 | 2 | 1 | 1 | 1 |
| Integration / novel transfer | 1 | 1 | 1 | 1 | 1 | 2 |
| Appropriate scope/pacing | 1 | 1 | 2 | 2 | 2 | 2 |
| Week-two decoder architecture | 0 | 0 | 1 | 1 | 1 | 1 |
| Week-two CPU implementation/reference | 0 | 0 | 1 | 1 | 1 | 1 |
| Week-two shape and reasoning | 0 | 0 | 1 | 1 | 1 | 1 |
| Week-two coherent continuation | 1 | 1 | 2 | 2 | 2 | 2 |
| **Total (24)** | **9** | **7** | **13** | **13** | **15** | **18** |

The deeper accepted candidate is a separate actual Pro/Flash output, not an overwrite of the currently evaluated curriculum revision. This is 18/24 independent rubric coverage, compared with 9/24 for the stronger standalone baseline; it is not a percentage of knowledge mastered. The baseline performed better at specifying a concrete runtime/command: gains are not uniform.

Concrete differences with learner value:

- The direct standalone response emphasized backend serving behavior and a strong real runtime baseline, but did not develop explicit tensor axes or causal decoder internals. Baymax now schedules shapes, embeddings, vocabulary logits/softmax and later causal attention in dependency order rather than treating inference only as an operations problem.
- Earlier Baymax plans named mechanisms but skipped a real measured baseline. The deeper plan asks for a reproducible runtime/version/settings record, observed output count and stop reason, and distinguishes cold loading from warmed elapsed measurement.
- Earlier plans said compare short and long prompts. The deeper plan asks for a hypothesis **before** the experiment, 2–3 warmed repeats each, fixed generation settings and output cap, actual counts, confound and next experiment; it accepts a null result rather than promising speed.
- The deeper plan introduces two simple greedy next-token steps with argmax/append/recompute and an independent reference, plus a fresh integration challenge. This is a learning mechanism exercise, not synthetic performance evidence.
- Remaining shortcomings: no fully specified phase-aware prefill versus decode exercise, no concrete checkpoint in the unbound plan, partial later decoder trace. Independent review found that one success condition incorrectly demanded changed logits after recomputation (equality can be valid), and another assumed access to actual internal tensors. Targeted repair required before claiming that plan flawless.

## 2. Research relevance, actual matched corpora

These comparisons hold the actual licensed corpus, confirmed learning need and candidate caps fixed for each pair. They measure relevance and availability of direct supporting material, not automatic fact entailment.

| Learning need | Before | After | Practical value |
|---|---|---|---|
| Day 1 real-model baseline | 18 spans from 6 docs; no exact one-token-at-a-time passage | 14 spans, still 6 docs; 1 exact passage; official API and benchmark CLI rank first | The teacher can explain generation using a directly relevant passage instead of unrelated broad documents. |
| Day 2 tokenizer behavior | 5/14 topical spans (35.7%); cache/mask clutter | 9/12 topical spans (75.0%); cache/mask sources absent | More relevant context in a smaller packet, +39.3 percentage points of lexical topical density, about 2.1×. |
| Runtime setup | 0/9 top-three placements from real installation/model-loading guides, all tokenizer sources | 6/9 setup-relevant placements (two per source need) | A learner installing a model receives direct setup docs rather than tokenization theory. |
| Selected actual workload (4 Day-1 units, 3 source needs each) | 0/36 top-three placements of the selected runtime's pinned sources | 24/24 top-two placements from selected runtime/checkpoint/loop sources | Exercises stay on one relevant tool and artifact, not mix incompatible example API fields. |
| Actual code context | Fragmented individual timer and counter lines | Full contiguous 2,589-character authoritative generation-loop fragment, exact stored offsets/hash | A reviewer can inspect actual sequence, branches and timer boundaries; isolated lines cannot establish them. |

The initial matched local comparisons used 15, then 16, then 19 actual licensed fragments, respectively. Every pair reused its own same corpus; do not infer that the different corpora are interchangeable. These are observed ranking/coverage measures, not a claim that each final passage supports every lesson assertion.

Actual public search is a separate measurement. Original broad route returned 17 lead placements, none directly sufficient for the intended local baseline by title-level inspection, including irrelevant marketing and ISO quality pages. Refined actual final routes returned nine leads across three queries: four retained (two benchmarking leads, one exact official Generate API page and one official Tokenizers navigation index), five withheld for mismatched intent. Seven successful index calls across deliberate refinements. The navigation index is not factual proof. Public search and native X access remain limitations; no actual X practitioner coverage was obtained, and no paid search was substituted.

## 3. Teaching usefulness and quality gates

Actual full-day authoring initially blocked all six sessions (zero approved). A second 135-minute run also blocked all six. Compact-unit architecture allows independently scoped revisions. First v3 integrated day initially had two model-eligible previews, neither independently accepted; after actual repairs all four blocked. The owner-context run produced one independently useful setup exercise, actual command execution from a clean directory, matching example commands and exact HTTP test-owner approval/readback. That unit rendered on desktop and mobile with an interactive mechanism and assessment prompt. A later visual inspection found a residual false claim about printed model information, so its executable lab success is **not** represented as flawless teaching.

The technical verification work demonstrates real improvements rather than pass counts: an erroneous attention example was rejected by execution, then a corrected lab checked eight independently computed matrices at absolute tolerance 1e-6; a projection example corrected a false matrix-shape error after actual execution; a controlled tokenizer exercise printed actual aligned token IDs/pieces/decode output without claiming named pretrained IDs. Scoped repair preserves good prior blocks and rejects unchanged required targets. Independent source/technical auditing is still being improved; a model passing review is not sufficient evidence.

Final first-week quality assessment requires independently useful material for the actual planned units, correct and appropriately timed explanations, real executable lab validation when promised, relevant source evidence, genuinely different transfer checks, and exact application flow. Report unresolved limitations honestly. Actual human retention, transfer or mastery cannot be claimed from model evaluation or test-owner approval alone.
