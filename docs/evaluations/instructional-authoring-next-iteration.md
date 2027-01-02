# Instructional authoring: evidence from the 135-minute pilot

This is a follow-up design recommendation, not a claim that the full curriculum or learner mastery is verified. All quality probes referenced here used actual OpenCode Go DeepSeek calls; captured-JSON replays verify deterministic implementation only.

## Observed failure pattern

- The earlier 30-minute inference-serving lesson reached a useful candidate after independent semantic review and repair. It taught a discriminating performance concept, showed a calculated example and scoped a practical measurement.
- Single-shot 135-minute lessons for tokenization and attention repeatedly failed even with Pro. In tokenization, named pretrained tokenizer behavior drifted beyond the supplied source and installation/download prerequisites obscured the mechanism. Even an independent repair prescribing a controlled local vocabulary initially failed strict shape limits.
- In attention, scalar-only schema initially rejected legitimate tensor work. Typed matrix operations fixed the representational issue but not the factual problem: an actual Pro candidate supplied incorrect softmax weights and propagated them into the weighted sum. Canonical deterministic calculations exposed this. An eligible candidate subsequently gave a four-decimal expected output as though it met the 1e-6 tolerance. Actual CPU torch execution independently confirmed the mismatch. That candidate is not a high-quality learning result despite the critic's pass.
- A later repair addressed scope and produced intermediate checks, but it used the same torch formula to calculate both output and reference, which is tautological. The independent server-derived matrix artifact now allows actual reference comparison. It is not an assertion that generated lab code runs or that a learner has acquired mastery.
- Actual role tracing confirmed Pro author and critic calls, and Flash format-only recovery. Format recovery cannot substitute for semantic review or factual correctness.

## Recommended next milestone: compact units within a day

Preserve the confirmed curriculum's meaning, sequence, overall time budget, scope, and revision authority. Do not ask an instructional author to synthesize an entire 135-minute day in one JSON response. Plan 2–4 independently understandable units (typically 25–45 minutes) that together satisfy the actual day criterion. A unit has one concrete observable skill, one mechanism, one appropriate worked example or safe visual, one bounded practice activity, and an unseen check. Keep prerequisites explicit and distinguish instruction from assessment.

Example for one day on scaled dot-product attention (illustrative decomposition; not an approved revised curriculum):

1. Build a mental model of Q/K/V and matrix shapes. Draw a tiny projection flow, compute one row, then explain where input/output dimensions come from.
2. Calculate attention scores, scaling, and row-wise softmax. Use server-derived matrix values and compare equal versus separated logits. Verify all weights sum to one.
3. Implement the entire unmasked tiny attention pipeline and compare every intermediate tensor to an independent immutable reference. Diagnose a new wrong-shape or wrong-axis scenario, rather than repeat the same example.

A day should be eligible only when each required unit is independently reviewed, the aggregate criterion coverage is complete, no unit exceeds its allocation, no duplicated practice is counted twice, and the final check assesses transfer across the sequence. Keep one stable day revision linking exact unit revisions and evidence; separately track unit outcomes and aggregate mastery. Owner approval of one unit must not silently approve the entire day.

## Acceptance experiment

Run a paired actual-model experiment on the same confirmed criterion, evidence and learner context: one 135-minute author/critic candidate vs. compact units with the same total budget. Use Pro for semantic work and Flash only for format-only recovery. Record actual provider calls, per-unit eligibility, failure taxonomy, factual/arithmetical/code execution evidence, learner-visible reading/practice effort, and independent learner evaluation. Execute only reviewed, safe generated lab code in a controlled environment; record actual outputs and independent reference comparisons rather than fabricated results.

Do not declare victory based on the count of reviewed units, a model verdict, or successful schema parsing. A day is simply a proposal until exact owner approval and observed learner exercise evidence; actual human retention needs separate measurement.
