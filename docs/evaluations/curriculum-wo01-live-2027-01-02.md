# Curriculum planning candidate — live two-week foundation pilot

## What was exercised

The goal was a broad request to learn inference engineering. The learner had
general software/backend experience, but no assumed mastery of model internals.
The latter part of the investigation deliberately narrowed the immediate
learning window to two weeks, six study days per week, 135 minutes per study
day. The long-term capability was not treated as something to master in two
weeks. No evaluation reference roadmap was supplied to the planner or reviewer.

The live provider was OpenCode Go `deepseek-v4.1-flash` through the shared
AgentClient, with user-authorized model consent and independently scoped model
sessions. The API key and raw private responses were not committed. PostgreSQL
17 + pgvector ran in a disposable database and the HTTP application was the real
Fastify route registration. No fake provider took part.

## Observations and iterations

- The initial single-call, long-horizon curriculum was structurally fragile:
  real outputs misplaced nested arrays, supplied redundant aggregate fields,
  and sometimes introduced three concept labels per day. A valid 16-week
  response still overemphasized familiar infrastructure work and relegated
  hardware theory to a late isolated survey. It was not evidence of a useful
  learning curriculum.
- Separate model calls for the flat milestone graph and first-week day
  expansion made the structure much more reliable. Deterministic validation
  checks week IDs, budget sums, prerequisites, day membership, activities and
  time bounds before another stage runs.
- Initial short-window plans promised too much implementation (entire model,
  caching, batching, and profiling) for a learner with unknown model-math
  preparation. Independent model critique found material pace and experimental
  validity issues; the application rejected the drafts. Prompt revisions
  narrowed the promised outcome and preserved deferred scope explicitly.
- The final two-week live run returned a draft in **62.032 seconds**. It required
  six actual provider calls (outline, week expansion, reviewer; then one
  revision of each). Review one scored 8/10 but included three major defects
  (pace, sequence, assessment), so it was rejected. Review two scored 8/10 and
  reported only minor issues; it passed the candidate review gate. Provider
  usage reported 21,168 input and 8,270 completion tokens, Go billing, zero
  incremental cost, and USD 0.00476942 of subscription allowance. These are
  observations of one run, not general performance claims.
- The final first-week sequence was orientation/embedding baseline,
  tokenizer behavior, tensor shapes and numeric checks, unmasked single-head
  attention, causal masking and perturbation verification, then a small
  integration/transfer exercise. The second week's milestones addressed
  normalization/residual, output projection, MLP, and one decoder stage.
  Advanced work remained explicit in the backlog rather than being silently
  omitted or promised in the short window.

## Real HTTP checks

For the successful run, draft creation and confirmation returned 200, exact
confirmation replay returned an identical immutable revision (200), current
revision and existing objective lookups returned 200, and changed replay
returned 409. All six first-week day binding requests, exact binding replays,
and existing objective lookups passed assertions. The revision contains
10 prerequisite-ordered outcomes and six daily entries.

The committed opt-in integration test was then executed as a separate real
provider trial: **1 passed, 0 failed, 0 skipped**, with 32.731 seconds for the
test (48.314 seconds total). It additionally exercised concurrent exact
confirmation, competing confirmation conflict, isolation between two owner
accounts, and historical revision read. No fake provider or replayed model
response was used in this regression.

Run the opt-in live integration regression (requires an explicitly configured
real model and disposable PostgreSQL database):

```sh
BAYMAX_LIVE_CURRICULUM=1 node --import tsx --test tests/integration/knowledge-opportunities/curriculum-live.test.ts
```

Supply `BAYMAX_MODEL_KEY` through the execution environment or a secret store,
never a command-line argument or committed file. Optional
`BAYMAX_MODEL_URL` and `BAYMAX_MODEL_NAME` select a configured provider;
the test defaults to the observed Go chat endpoint/model. The ordinary test
suite skips this live integration unless explicitly enabled. A model or
network failure is a real failed live trial, not silently replaced with a fake.

## Candidate limitations

Review is an independent model advisory, not proof of learner mastery or
truth; acceptance also requires deterministic graph, budget, context, and
persistence validation. A human learner-perspective evaluation and lesson
authoring remain essential. The final reviewer identified minor improvement
opportunities: teach output projection independently without misrepresenting
real decoder order, make the deferred-scope explanation required, and make the
week-one checkpoint explicitly distinct from the eventual two-week result.
Manual inspection also noted that the tokenizer exercise should ask learners
to observe and explain actual normalization behavior, not require a particular
count of round-trip mismatches regardless of the chosen tokenizer.

The first-week roadmap is fully expanded; later weeks are milestone level,
not pretended completed lessons. Profile evidence is minimally projected
and no prerequisite is automatically declared completed merely because model
text suggests prior knowledge. Exact objective bindings are immutable and do
not mark a lesson served or any concept mastered. Legacy discovery still
requires registered visible topic scope; empty-profile curriculum objectives
are private and available to the curriculum-specific route, not automatically
qualified as legacy discovery work.

The candidate routes require owner authority and explicit model consent for
drafts; no provider is called if no model is configured. Existing learning
planner contracts remain unchanged. No production deployment/default activation
is implied by this report.

## Subject-expert advisory (follow-up)

At the owner's request, an independent subject-expert invocation now precedes
the outline planner. It proposes a prerequisite-linked concept map, likely
misconceptions, small practical experiments, an immediate focus and research
query ideas from model knowledge **without performing search or claiming
evidence**. Advice and research leads carry distinct advisory-only and
unverified-lead authority markers. Owner exclusions filter the concept graph,
including dependent nodes, before it enters the planner. A short two-week
window accepts no more than five current-window concepts; later concepts
remain visible. The first-week expansion receives only applicable concepts,
misconceptions and experiments, while final independent review does not see
the expert advice and preserves the existing deterministic and instructional
gates. The planner can reject an unsuitable suggestion.

Two actual standalone OpenCode Go DeepSeek Flash expert trials were run
against the broad inference-engineering goal and the same short learning
window. The initial trial produced 11 concepts, 5 misconception checks,
4 experiments and 5 unverified source queries in 21.645 seconds, but it
prematurely prioritized optimization techniques and lacked the necessary
numerical/model foundations. It was useful as a later-field map rather than
the immediate learning plan.

The refined expert prompt led to a valid 10-concept advisory in 28.428 seconds
(after one bounded structural correction). It recommended five current-window
foundations: token IDs/representations; tensor shapes/numeric operations;
embeddings/logits; attention correctness; a tiny decoder integration.
Generation loops, KV caches, serving, hardware/quantization and distributed
operation were deferred. The advisory suggested four feasible 35–70 minute
experiments and contained five misconception checks and five unverified
research leads. The refined run consumed 2,162 prompt and 4,034 completion
tokens over two provider requests; Go reported zero incremental cost and
USD 0.00164682 of allowance. This verifies the live subject-expert adapter
and advisory contract, not the factual accuracy of individual advice or the
pedagogical utility of a final lesson. The integrated curriculum regression
now also asserts that real expert advice is present with correct authority
labels.

Reviewer/designer prompts were tightened against unverified implementation
claims: accept a scientifically valid null observation, do not require a
tokenizer round-trip mismatch, and use a simple mathematical oracle or
identical-input/parameter reference rather than force an arbitrary library.

### Full subject-expert-enabled route verification

A subsequent actual two-week HTTP trial exercised the expert together with
the outline, day expansion and independent critic. The first integrated
attempt correctly bounded the expert's immediate concept count, but both
critic responses exceeded a benign six-item strengths limit, so the route
failed closed rather than persisting a draft. Manual review also identified
that the planned real-model observation was postponed to week two. The
follow-up prompt makes a real small-model/run observation an early,
prerequisite-free orientation activity (day 1 or 2) with explicit fallback;
critic text remains bounded without rejecting harmless extra strengths.

The next actual Flash-model trial completed the whole route in **42.901
seconds** in four real provider calls (expert, outline, first-week expansion,
independent critic). The critic rated it 8/10 with only minor issues; draft,
confirmation, identical replay, current read, and objective lookup all
returned HTTP 200, changed replay returned 409, and all six first-week
objective bindings and exact replays passed. The revision held two milestones
and twelve outcomes. The expert advisory was persisted with advisory-only
authority and its five source queries remained unverified leads. Go reported
13,403 input tokens, 6,021 completion tokens, zero incremental cost, and
USD 0.00337383 of subscription allowance.

Manual learner-oriented comparison found a more useful foundation than the
earlier toy-only first day: the first day now plans an accessible trained
model/runtime run with actual generated token count, observed timing,
model/runtime configuration and hardware, or an explicit access limitation
rather than a toy benchmark. Days 2–5 connect real tokenizer observations
(accepting no normalization effect), tensor contracts and hand calculations,
embedding-to-logits projection, and softmax/selection. Transfer checks vary
shapes, token IDs, projection weights, and prompts. Day 6 connects the
observed real run to the small numerical experiments without confusing
them. Week 2 deliberately deepens single-head attention and causal masking;
advanced implementation/optimization remains deferred. The earlier model
review errors involving mandatory tokenizer mismatch or forced heavy
library comparison were not repeated in this accepted plan.

Remaining practical caveats: setup/download may consume more than day 1's
75-minute practice slot, so lesson authoring should supply concrete
laptop-friendly alternatives and an access fallback. Week two should keep
the output projection and generation orientation narrow enough to preserve
attention depth. This is a real-model evaluation of curriculum output, not
a measurement of the learner's actual lab execution or mastery, and the
observed improvement combines the subject expert with prompt repairs rather
than an isolated controlled subject-expert ablation.

### Pro-only planner is not yet a passing route

A separate actual route trial used the authenticated OpenCode Go model ID
`deepseek-v4-pro` for the subject expert, outline, week formatting and
independent critique. The subject expert produced a sensible graph (five
current and three deferred concepts) with four experiments and five unverified
research leads. All three bounded review rounds scored 7/10 and identified
major sequencing or pacing/scope problems. The outline and first-week
expansion remained nearly identical between revisions despite feedback:
attention was introduced prematurely before its dedicated milestone, decoder
stage work was overly broad, and the earlier one-prompt real observation was
not a controlled comparison. HTTP 400 was returned without saving a rejected
plan; no confirmation or day binding was attempted. Ten real requests used
43,307 prompt and 14,172 completion tokens; incremental Go billed cost was
zero, with USD 0.187374 of subscription allowance. The accepted Flash trial
above remains separate evidence; no passing Pro-only result is claimed.

The follow-up adapter supports separately provisioning the planner's structured
AgentClient and independent CurriculumCriticClient while keeping its original
single-client layer compatible. The quality threshold is unchanged. The
prompts now favor a minimal warm short/long prompt comparison with fixed
generation settings/output budget and actual recorded input/output counts,
configuration, elapsed time, and hypothesis; the last day must interpret
that observation and one confound rather than merely trace model shapes.
They also call out a causal-mask invariance experiment when relevant and
explicitly instruct repair to replace challenged portions of a rejected plan.
These are targeted changes inspired by manual review of real output. The
mixed-model route with these refinements requires its own real-provider trial
before being described as an accepted result.

### Actual mixed-model curriculum trials and format-only repair

The user-approved role split was verified at the provider boundary: DeepSeek
Pro (`deepseek-v4-pro`) supplied the subject expert and independent teaching
critique, and DeepSeek Flash (`deepseek-v4.1-flash`) generated the milestone
outline and daily schedule. Three actual two-week HTTP route trials used this
split; none returned an accepted draft. Incremental billed cost remained zero.

| Trial | Actual provider calls | Prompt/completion tokens | Subscription allowance | Outcome |
|---|---:|---:|---:|---|
| Mixed 1 | 8 | 35,530 / 12,489 | $0.05197844 | HTTP 502; reviewer summary overlength initially, then day criterion length correction dropped an outcome ID |
| Mixed 2 | 4 | 11,432 / 8,048 | $0.03995671 | HTTP 502; a 542-character milestone criterion exceeded its 500-character bound and the correction repeated it |
| Mixed 3 | 8 | 42,588 / 13,134 | $0.04236798 | HTTP 502; initial Pro critique scored 7/10, then Flash repair exceeded the 400-character practice title bound and repeated it unchanged |

The second and third candidates explicitly introduced a real trained-model
warm short/long prompt comparison with actual input/output token counts,
fixed settings/output budget and measured elapsed time, followed by a day-six
interpretation with hypothesis, confound, and next experiment. They limited
the first week to tokenization, numeric shape/matmul, embeddings, vocabulary
logits and stable softmax; the second week focused on attention and a
simplified decoder trace rather than full model implementation. This is an
improvement in intended learning sequence, not an accepted draft or proof
that the learner can complete the practical exercise.

Changes prompted by actual failures preserve the day-to-objective criterion
limit. Week-level criteria use a bounded 700-character allowance, reviewer
summaries a bounded 1600-character allowance, and schema correction includes
exact offending fields and missing IDs. The final format-only mechanism is
restricted to candidates whose only errors are overlong strings: a bounded
Flash request sees only those strings and limits, replacements are constrained
to exact indexes, and the full original schema must pass after replacement.
No criterion is truncated, no unknown field is edited, and the independent
quality gate still applies.

A focused actual continuation of the third captured plan tested the mechanism.
On its second narrowly refined Flash prompt, the invalid activity title was
compacted from 422 to 385 characters, exact structural equality of every
other field passed, full curriculum schema and scoped owner-domain validation
passed against disposable PostgreSQL. A new actual independent Pro critique
then rated this candidate **7/10, not useful**, with major issues concerning
Day 1 setup plus comparison, and the need to inspect tokenization before or
alongside the comparison. Therefore it was not promoted or persisted, and the
HTTP route did not accept it. The successful focused continuation consumed
5,238 prompt / 986 completion tokens and $0.01974282 of subscription
allowance. An earlier focused compaction response was invalid and failed
closed. Manual short-horizon rubric inspection of the final candidate was
13/24 (9/16 week 1, 4/8 week 2); it improved the measurement and transfer
intent but still lacked repeat/phase-aware measurement detail and several
practical integrations. This score is qualitative, not measured retention.

A subsequent substantive continuation used the actual failed stage candidate,
its persisted-in-probe expert advisory, and the real Pro review's feedback.
Flash generated an updated outline and day schedule; the narrow compactor
repaired one text defect in the ordinary proposer path; actual domain
validation passed. Day 1 now schedules setup and a single real generation,
Day 2 inspects actual tokenizer behavior before the warmed comparison, Day 5
looks at real model vocabulary/embedding dimensions, and Day 6 reruns and
interprets the comparison. The output retained 70–75 minute practice units
rather than honoring the requested shorter learning units. An independent
actual Pro review again scored 7/10 and marked the candidate not useful (major
Day 2 pacing and purported second-week sequencing). The latter critique
incorrectly inferred day-level allocation from week-level outcomes despite
instructions, highlighting the need for evidence-specific review and a more
explicit unit-level contract, not relaxed quality thresholds. This four-call
stage continuation completed in 44.253 seconds, 19,989 prompt and 5,201
completion tokens, $0 incremental billed cost and $0.02323818 allowance. No
revision was saved or promoted. Qualitative frozen rubric inspection is
approximately 14/24, still below the intended learner-value bar.

### v3 bounded learning units: accepted actual mixed-model route

A versioned architecture change makes each day a sequence of observable,
independently scoped learning units rather than a monolithic session. New v3
revisions must include 3–6 units with exact total daily minutes, 25–45
minutes each on a study day of at least 90 minutes (shorter requested days
support 5–45 minutes). Each unit identifies its kind, purpose, outcome scope,
criterion component, prerequisite unit IDs and success condition. Unit IDs
and criterion IDs are normalized semantically; the final unit must be a
cumulative check; activity lists are derived from the unit breakdown, not
independent duplicate schedules. Structural validation must pass before
independent review. Earlier confirmed v1/v2 plans remain readable; the
actual prior accepted v2 revision still parsed and failed when merely
relabeled v3, with one missing-unit issue per day.

A matched actual two-week HTTP trial used the identical broad learner goal,
6 study days at 135 minutes each, Pro expert and critique, and Flash outline
and week generation. **It passed in 94.502 seconds in four actual provider
calls**. The independent Pro review scored 8/10, useful, minor issues only.
Every day had exactly four units (30, 40, 40, 25 minutes), totaling 135
minutes, with validated unit outcome coverage, explicit same-day prerequisite
links and unique stable criteria. Draft/confirmation/read/replay/objective
requests returned HTTP 200; changed replay returned 409; all six day-level
bindings and exact replays passed. No gate was relaxed and no synthetic
model output was used. This verifies existing day-level authority; exact
unit-level teaching authority is a separate integration milestone.

Actual plan: Day 1 orientation, setup, one real trained-model generation and
honest baseline check; Day 2 tokenizer observation table, then warmed
short/long fixed-budget comparison; Day 3 axis meanings/matmul/variable
sequence shape check; Day 4 embedding and logit interfaces, softmax and
projection distinction; Day 5 independent oracle; Day 6 repeated comparison
and interpretation artifact. Week 2 focuses on single-head attention and
correctness, including a future-token perturbation that must not change
an earlier attention output, followed by a narrow decoder-stage trace and
consolidation. Advanced subdisciplines remain in the deferred backlog. The
critic cited actual week-2 outcome estimates (150 and 90 minutes), rather
than inferring nonexistent day allocations.

Usage: 19,205 prompt and 8,590 completion tokens; zero incremental billed
cost and $0.05144444 of subscription allowance. Qualitative frozen
short-window rubric inspection: approximately 15/24 (10/16 first week,
5/8 second week), improving on prior accepted and rejected candidates.
The rubric is not a proof of learner mastery or an isolated causal ablation.
Remaining limitations include no phase-specific prefill/decode and cold/warm
instrumentation detail, no exact repeat count/measurement units, no explicit
real greedy next-token loop, and a narrower-than-full decoder trace; the
review flagged possible repetition on Day 5. The accepted curriculum is a
meaningful structured foundation but actual learner-facing lessons and
practice must separately pass their independent authority/review gates.

### Environment continuity binding (no new model calls)

Actual lesson generation exposed a cross-unit contradiction: orientation and
later checks selected different runtimes/workloads despite a coherent day
plan. The environment contract now carries an explicit owner-selected tool,
runtime, artifact ID/version, constraints and planned/observed status with
consent. Selection is not produced by the planner. The immutable binding is
owner-scoped, versioned and explicitly `owner-reported`; a planned selection
is not successful setup, and an owner-reported observation is not independent
verification. Related research and teaching should consume the exact binding,
not silently choose alternatives; public source ranking must not transmit
private constraints or setup observations.

The owner-only `POST /api/v1/knowledge/curricula/:id/environment` accepts
`{expectedRevision, idempotencyKey, selection, learnerConsent:true}`. It
creates a new immutable revision of an already reviewed outline, retaining
milestones, study units and prior review (which is not a new environment
feasibility verdict), rebinds the initial objective, and does not invoke any
LLM. A stale profile or revision fails closed; explicit null clears the
selection. Historic revisions are unchanged. A fresh draft can also carry
`learningEnvironment` in its owner-supplied request; omission during editing
preserves an existing selection and explicit null clears it. Planner and
subject expert see selections as binding context, never as permission to
claim setup success.

Deterministic route verification replayed the actual earlier accepted
v3 model-generated draft into disposable PostgreSQL, then confirmed it with
no model configured. The evaluator, not the actual learner, explicitly
selected a planned CPU llama2.c/TinyStories 260K workload. No installation or
successful generation was claimed. Actual HTTP results: confirmation 200,
environment binding 200 (new revision 2), exact replay 200, changed replay
409, stale revision 409, cross-owner access 404, historical revision 1 read
200 exact, Day 2 rebind 200, explicit clear 200 (revision 3), historical
revision 2 read 200 exact. Study units, milestones and independent review
were unchanged; the objective binding identity changed. This verifies
immutable authority and persistence on previously real model output, not
new learning quality, selected workload readiness or actual user preference.

### Separate deeper v3 curriculum candidate

A targeted prompt refinement retained realistic two-week scope and the exact
bounded unit architecture, while making inference measurement conditions and
an introductory greedy next-token transfer task explicit. A fresh actual
mixed-model route trial used the same broad goal and schedule, with no
selected environment and no private reference sent to the models. It did not
overwrite any previously approved curriculum or learner environment.

The Pro subject expert initially exceeded the five-current-concept cap and
was corrected on its second actual call. Flash produced the outline and all
24 first-week units. Independent Pro critique scored **8/10, useful, only
minor issues**. The actual route passed in 130.708 seconds (five calls), with
exact four units per day, 25–45 minutes each and 135 minutes total per day;
confirmation/read/replay/objective requests returned 200, changed replay
409, and all six day-level bindings and replays passed. Actual usage was
22,564 prompt and 12,092 completion tokens, $0 incremental billed cost, and
$0.08194623 subscription allowance.

The accepted candidate records runtime/version, hardware, cold load versus
warmed generation duration with units, actual input/output token counts and
observable EOS/stop reason, rather than the requested token cap. Day 2
states a hypothesis before comparing short and long prompts, warms the
runtime, performs 2–3 runs per prompt with identical settings, and records
counts/time, observed result, confound and next experiment. Day 3 verifies
matrix multiplication and shape rules; Day 4 checks embedding lookup,
vocabulary logits and stable softmax; Day 5 runs two illustrative greedy
steps with explicit logits, argmax, appended token IDs and recomputation,
checked against a hand-computed or independent oracle. The toy is explicitly
not the trained-model benchmark. Day 6 integrates actual recorded evidence
and a fresh transfer task. Week 2 verifies single-head scaled attention,
causal future-token perturbation invariance, an honestly limited decoder
stage trace and a reproducible check script. Advanced mechanisms remain
explicitly deferred.

Qualitative frozen short-horizon rubric score is approximately **18/24**
(13/16 week 1, 5/8 week 2), up from the previous 15/24 accepted v3 plan.
The result is not a learner retention measurement or an isolated causal
ablation. Remaining gaps: phase boundaries and unavailable timing are
acknowledged, but explicit prefill-versus-decode instruction/instrumentation
is not a complete criterion; the actual workload/model revision is not
selected in this trial; the second-week trace is not a full decoder. Minor
Pro concerns were Day 2 pacing, a potentially tight 90-minute integration
outcome, and explicit comparison of attention-score and vocabulary
softmax. Learner-facing materials and real practice are still separate
authority gates. Existing environment-bound accepted revision is unaffected.

### Narrow independent correction of deeper candidate

Independent learner review found two concrete defects in the actual 18/24
candidate: Day 4's embedding extraction presumed real tensor access, and Day
5's second greedy step required changed logits even if an identical output
was scientifically correct. A narrow actual Flash patch changed only Day 4
unit 2 plus its corresponding day/outcome text, and Day 5 unit 3's purpose
and success condition. The first patch failed strict field length and was
incomplete; the second repaired both concepts but returned a 504-character
day criterion against its 500-character bound. A focused real Flash
compaction shortened that one field without regenerating anything else.
Exact restored equality against the original demonstrated that all unrelated
fields, IDs, prerequisite links, times and unit budgets were preserved in
the candidate. Full scope and structural validation passed against actual
disposable PostgreSQL learner context.

The repaired Day 4 uses real internals only if the selected runtime exposes
its documented tensors; otherwise an explicitly declared tiny embedding
table and output projection feed the mechanism exercise, labeled
illustrative and not evidence of real model internals. Day 5 now requires
actual token append, step-two recomputation and oracle agreement under an
identical tie policy, with identical logits/argmax accepted when correct.
An actual independent Pro critique scored 8/10, useful, minor issues only.
Remaining concerns were the unselected environment, variance reporting,
tight week-2 integration estimate and clarifying the namespace switch from
real tokenizer IDs to toy embedding indices. The same frozen rubric remains
approximately 18/24; removing two correctness problems is meaningful but
not a new breadth point or actual learner mastery. Four actual provider
calls (including the two unsuccessful patch attempts) used 13,808 prompt
and 1,722 completion tokens, $0 incremental billed cost and $0.03503736
subscription allowance.

This narrow result is a reviewed **candidate only**, not a new persisted
approved curriculum. Original IDs were retained for exact diff inspection;
normal domain canonicalization intentionally changes the IDs of modified
semantic criteria and their references in any future authority revision.
No existing approved curriculum, unit or learner environment was changed.
General planning and critique prompts were also tightened against both
errors for future runs.
