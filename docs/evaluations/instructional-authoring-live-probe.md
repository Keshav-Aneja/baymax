# Live instructional authoring probe (WO02 candidate)

**Purpose:** evaluate actual model-generated lesson usefulness, not synthetic model outputs. This is a focused 30-minute first-week inference engineering lesson, not the entire curriculum or evidence of learner mastery. Model inputs were the broad goal, a minimal backend-engineer preparation description, two explicit measurable criteria, and verified public documentation excerpts. The source packet was selected manually for this diagnostic; it does not establish that autonomous retrieval found the same evidence. Private excerpts, full model outputs and credentials are not in source control.

## Actual learning task

- Explain prefill versus decode and why reusing KV state helps without claiming all cached decode computation is constant.
- Compute prompt-evaluation and output-token throughput from documented timing fields; distinguish server phase rates from client-side time to first token (TTFT).
- Teach with a mechanism flow, worked calculation with labeled assumptions, local exercise and an unseen diagnostic check.

Primary evidence: [Ollama generate API](https://docs.ollama.com/api/generate), [Ollama installed-model list](https://docs.ollama.com/api/openai-models), [Ollama streaming](https://docs.ollama.com/capabilities/streaming), [Hugging Face Transformers cache explanation v5.13.1](https://huggingface.co/docs/transformers/v5.13.1/en/cache_explanation), [Transformers exporters](https://huggingface.co/docs/transformers/main/en/exporters), [NVIDIA Dynamo v1.3.0 disaggregated serving](https://docs.nvidia.com/dynamo/v1.3.0/user-guides/disaggregated-serving), [vLLM v0.36.0 benchmark metrics](https://docs.vllm.ai/en/v0.36.0/benchmarking/cli/).

## Observed iteration outcomes

These are actual provider calls through the shared AgentClient with OpenCode Go and separately generated critiques. A blocked output is not a successful learning experience. No token-count or cost estimate is claimed; the current structured client does not expose usage to this probe.

| Run | Model and change | Outcome |
| --- | --- | --- |
| Initial | deepseek-v4.1-flash, exact numeric typed schema | Two responses failed schema; model encoded decimal operands as strings. Added narrowly validated decimal-literal normalization to canonical numbers. |
| 2 | Flash, numeric normalization | Two real drafts and two critiques, 61.2s, blocked. Time over 30 minutes; ambiguous cache conditions; too-similar numeric transfer item; lab preparation issue. |
| 3 | Flash, explicit time allocation and enriched live source packet | First draft 30/30 minutes, 47.3s overall, blocked on substantive critique and invalid repair response. |
| 4 | Flash, schema diagnostics and measurement prompt | Two valid 30/30 drafts, 59.6s, but both independent critic responses failed display-summary shape. Model verdict and findings remain mandatory; display-only summary may now be derived from actual verdict/count. |
| 6 | Flash, valid critique boundary | 52.2s, blocked on cross-request latency inference, missing causal cache explanation, and weak transfer check. |
| 7 Flash | Same-session continuation using actual prior critique | 55.8s, still blocked, including a formation error in one attempted repair. |
| 7 Pro | deepseek-v4-pro, same input and prior critique | 36.5s, one valid draft and one review, model marked eligible with a minor finding. Independent reading uncovered a substantive factual error: it incorrectly generalized cached decode to constant per-step work. Therefore **not accepted as a useful-quality pass**. |
| 8 Pro | Same-session repair from actual reviewer findings and expanded HF evidence on attention cost | 40.2s, one valid authoring response and independent review, 30/30 minutes, **eligible for owner review, zero model findings**. Independent reading confirms major defects were corrected. |

One interrupted intermediate development call encountered a local missing import before the latest run; it is not counted as a model-quality result. These times are one-off observations, not robust latency distributions.

## Learner-oriented reading of the latest actual draft

The lesson begins with the runtime's two phases and their timing fields, then diagrams the per-layer KV reuse mechanism. It now explicitly distinguishes the saved K/V projection recomputation from full-context attention reading a growing cached prefix. It contains a worked numeric example that calculates 2,500 uncached prompt tokens/s and 50 output tokens/s from **illustrative** values, shows why the cached tokens must not appear in the timed numerator, and has a safe slider with fixed-duration assumption labeled. The local exercise compares actual requests only if a local model is available, guards missing or zero denominators and distinguishes the first nonempty output chunk from metadata/reasoning-only chunks. It does not assert universal rate ordering or cache hit behavior.

The unseen check asks learners to diagnose a colleague's constant-decode-cost claim and an incorrect prompt-rate calculation when the cached-token field is absent. It requires a conditional estimate rather than assuming the missing metric is zero, an independent output-rate calculation, and explains why TTFT cannot identify a single component delay. This is materially stronger than a list of papers or a recall-only quiz.

Remaining caveats: lab execution on the learner's machine was not observed; first-token timestamp measurement is described but not instrumented with a full client in this draft; an empty/static cache example must not imply all runtimes or prompts have this allocation strategy; a zero cached-token count is an observed no-hit, not missing evidence. Do not treat a numerical difference across separate requests as a component delay. A model critic can miss real factual defects, as demonstrated by Pro run 7. Independent review and current source validation remain necessary.

## Persistence and authorization verification

- Workspace contract, learning core, persistence and backend typechecks passed; targeted ESLint and the architecture checker passed. Full combined lint initially hit its process heap limit in parallel, then focused lint with a larger heap passed.
- The opt-in PostgreSQL integration test consumed an **actual** blocked live-model result: owner-private round-trip, cross-owner denial, duplicate revision constraints and exclusion of rejected drafts from approved lookup passed 1/1. It does not claim a manual real-world user approval.
- Rich proposals have immutable authoring and advisory review histories. The additive candidate owner review receipt is separate from legacy Material/Assessment, never silently activates them, and requires current bound curriculum/objective/day plus exact authorized evidence document/version/hash/offset revalidation. The private assessment path must independently retrieve a current approved rich revision. Public previews strip answer keys and review/evidence internals. This manual probe has external excerpts but no current owner-scoped exact corpus bindings, so it **cannot grant serving approval**.
- This focused result establishes generated content quality for one lesson under a curated real source packet. Autonomous source acquisition quality, whole first-week completion, actual browser serving of approved rich units, real learner transfer and retention are separate end-to-end gates.

## Run again

Use `node --import tsx scripts/evaluate-instructional-authoring.mts private-input.json private-output.json [prior-live-report.json] [independent-review-findings.json]` with the authorized model in process environment. The optional same-day prior result and separate reviewer findings carry actual defects into a bounded new attempt, rather than discarding previous learning. Output is exclusive-create, owner-only, and should remain under ignored private data. The integration test additionally takes `BAYMAX_LIVE_LESSON_REPORT` and the disposable PostgreSQL connection environment.
