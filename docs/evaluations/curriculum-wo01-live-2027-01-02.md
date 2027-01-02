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
