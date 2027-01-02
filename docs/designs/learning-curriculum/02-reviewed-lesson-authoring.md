# Work order 02 — Author a lesson from fixed evidence

**Status** — Proposed. [Series index](README.md) · [Curriculum planning](01-curriculum-planning.md) · [ADR 0039](../../adr/0039-reviewed-lesson-drafts.md)

[Implementation prompt](implementation-prompt-02.md)

## Outcome

Deliver the first reviewed bot-building week through Baymax's normal session path. Each lesson has a promise, an explanation, a worked example or practical task, and a check. Freeze an authorized evidence packet before authoring so this order can measure teaching and evidence selection independently of search.

The existing handoff critic revalidates approved material, support, scope, readiness, and time. Keep that independent handoff. Add a separate review of whether the lesson actually explains the promised mechanism and whether the check tests it.

## Authoring flow

1. The author receives the bound objective, expected preparation, study time, and a bounded set of exact current evidence references. The draft states what the learner will do, introduces the required terms, connects the mechanism in order, and uses a worked example that prepares the learner for a different check.
2. Every material factual statement and expected answer keeps a link to an authoritative claim or an exact reviewed source span. Mark illustrative inputs as assumptions. For this order, use pre-authored permitted teaching material where the existing support schema requires a direct anchor. A calculated example shows its assumptions and arithmetic, which a reviewer can reproduce. Verified source claims, assumed inputs, and toy results remain distinguishable in presentation and review.
3. Run a structured critique over the lesson and bound evidence. Findings include a criterion ID, a draft location or missing segment, a reason, an impact, and a proposed repair. Check for missing causal links, unsupported claims, wrong level, incoherent order, arithmetic errors, leading questions, and time overflow. Evidence, explanation, and preparation gaps map to different follow-up actions. Budget one focused revision in the first experiment. If an essential defect persists, keep the draft blocked or review a narrower unit with the parent remainder visible.
4. The authenticated owner approves an exact material and assessment revision through the existing authority. The critique is advisory. Approval and independent handoff revalidate current evidence and objective scope. Superseded drafts and reviews are inspectable by the owner, while the learner-facing unit contains public question fields and permitted citations.

## Verification loop regression

The fixture contains a sentence that refers back to the preceding failure and check. Exact extraction and support accept it, but the sentence-level topical anchor rejects it. The natural-language objective also fails to produce a facet under the current parser. Reproduce both behaviors in focused tests before making changes.

- Bind explicit ordered criteria for this fixture. The learner interprets the signal, revises the attempted change based on it, and reruns the check before accepting the work. Include the limit of what a passing check establishes if the session promises it.
- Evaluate tightly scoped, adjacent source context from the same authorized document version when a sentence depends on an antecedent. Require a criterion-specific, reviewed binding to the exact supporting spans. Application checks still apply to each span, including scope, freshness and contradiction handling. A related sentence elsewhere, quarantined text, or an unreviewed context mapping cannot pass.
- Keep the historical acquisition comparison reproducible. Add a named candidate regression that requires the revise-and-rerun step and rejects an intentionally incomplete lesson even when two sentences are directly supported. Include a distractor with similar words, an ambiguous antecedent, and an opposite-polarity passage.
- Use a synthetic task in the lesson. The learner sees a worker's duplicate-event test fail, explains what the failure shows, identifies a change, and reruns that check. In the separate check, a different event type or retry timing tests whether the learner understands why the revision is needed.

## Ownership and lifecycle

- Learning Sessions owns draft material and instructional review. Use its existing owner-scoped material registration and check registration boundary for approval. Research Curation remains the source of evidence and independent handoff validation through its read-only material port. Compose adapters in backend bootstrap.
- A draft revision pins the curriculum and objective references, evidence packet, ordered blocks, proposed check, rubric version, and authoring policy. A review pins the draft revision and reviewed evidence. Store draft and advisory review records separately from approved material. Approval compares the expected draft revision and current evidence and registers the approved artifact idempotently. Preserve existing answer key visibility and assessment evidence authority.
- Begin with human authoring and critique, or an injected structured fake to test request/response paths. Any separately approved structured model adapter uses the shared AgentClient, caller-owned schema, and bounded task inputs. Inspect model context for answer keys, private profile data, and unauthorized source text before any dispatch. Persist structured findings and revision links.
- Lifecycle states are draft, revision requested, eligible for owner review, approved, and blocked. Stale evidence or a changed objective requires revalidation. Approval failure leaves the draft available for repair. No draft inherits an older revision's approval.

## Implementation and acceptance

1. Freeze fixed evidence, baseline material, learner level, likely misconceptions, and check criteria for the first week. Include a selection and explanation case for each of verification, KV caching, and quarks as development probes.
2. Implement draft validation and review findings, then the context-dependent verification regression. Check valid local references, offsets, contradictory sources, excessive length, and stale approvals.
3. Connect owner approval through existing material and assessment registration. Test unauthorized approval, two simultaneous reviews, exact retries, changed drafts, failed write rollback, and citations that cease to be authorized between draft and serving.
4. Run the complete first-week journey from confirmed curriculum to opening, checking, and recording each reviewed session. Keep the baseline online evaluation separate. Have an independent reviewer compare the old and new material using the same evidence for mechanism coverage, level, clarity, and check validity.

**Exit evidence** — The real application serves the reviewed pilot without manual database edits, the named fixture fails if the loop remains open, and reviewers can identify the specific improvements or unresolved defects. User transfer and retention are measured in the next order.

[Reviewed whole-unit handoff](../../adr/0028-reviewed-lesson-selection-and-private-handoff.md) · [Owner-reviewed materials](../../adr/0029-owner-reviewed-material-and-session-boundaries.md) · [Full-text comparison](../../../tests/integration/research-curation/fulltext-benchmark.test.ts)
