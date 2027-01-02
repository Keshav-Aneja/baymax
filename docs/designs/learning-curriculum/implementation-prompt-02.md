# Implementation prompt — Work Order 02

Copy this Markdown into the implementation session.

## Assignment

Implement [Work Order 02, Reviewed lesson authoring](02-reviewed-lesson-authoring.md). Use the confirmed curriculum and objective bindings from Work Order 01 to serve one reviewed week of the bot curriculum through Baymax's existing learning session path. Build authoring and instructional review over a fixed authorized corpus. Keep curriculum adaptation, new search behavior, and live-model experiments for their own work orders.

Read [AGENTS.md](../../../AGENTS.md), [backend architecture](../../backend-architecture.md), the [ADR index](../../adr/README.md), [ADR 0028](../../adr/0028-reviewed-lesson-selection-and-private-handoff.md), [ADR 0029](../../adr/0029-owner-reviewed-material-and-session-boundaries.md), and [proposed ADR 0039](../../adr/0039-reviewed-lesson-drafts.md). Verify Work Order 01's handoff. Trace the current material and assessment registration, source support validation, whole-unit selection, and stale evidence revalidation before changing the serving path.

## Pilot and controls

- Freeze one approved source packet per lesson, the owner-reviewed baseline material, learner level, and the specific outcomes each check should test. Use synthetic bot events and the existing offline full-text fixtures. Keep expected answers and grading keys separate from the author input and public responses.
- Reproduce the verification fixture through existing boundaries. The exact sentence about using the test failure to revise and rerun has support, but refers to earlier sentences. Confirm whether the Work Order 01 planning path now provides assessable criteria and locate the sentence-level curation rejection. Preserve the historical metadata versus full-text comparison.
- Use KV caching and quarks as development probes. Require a reproducible calculation with labeled assumptions for cache capacity where the session promises one, and an ordered explanation that distinguishes what a scattering experiment observes from what it supports. Choose only evidence and review checks appropriate to each promised scope.

## Implementation sequence

1. **Drafts.** Define scoped schema-first input and lifecycle contracts for ordered explanation, example, limitation, and check content within the existing lesson material constraints. Bind each draft revision to owner, curriculum and objective versions, exact claim or source references, check and rubric, and authoring policy. Persist draft and advisory review history apart from approved material. Begin with owner-authored content or an injected fake fixture so the full flow can be tested offline.
2. **Instructional review.** Provide criterion-level findings for missing causal steps, wrong level, unsupported facts or examples, time, and check validity. Each finding identifies an affected location or missing segment and an actionable repair. Allow one focused revision in the pilot. Distinguish a teaching repair, an evidence gap, and a preparation gap in the output. Require explicit owner approval for the exact revised material and registered check.
3. **Context-bound support.** Add the smallest candidate path that can admit a reviewed mapping to exact adjacent source spans from the same current authorized version. Verify that the authoring path and the independent serving gate agree on correct scope, anchor, polarity and support. Keep existing guards for unrelated statements, stale source rights, ambiguities, contradictions and quarantined content. Require the revise-and-rerun step by name in a new regression even when the rest of the output has supported citations.
4. **Serving.** Connect approval through the existing Material and Assessment authorities, then through real research handoff and the learning-session UI. Apply expected draft revision and idempotency checks. Revalidate evidence and source scope before serving approved content. Keep the answer key and private review trace inside authorized surfaces.
5. **Compare and hand off.** Run tests across the normal API and browser path. Compare the reviewed draft with a strong baseline at the same evidence and time budget. Report mechanism coverage, clarity, appropriateness, source integrity, and check validity. Record human or blinded review where available, and report learner outcomes separately in Work Order 03.

## Required acceptance cases

| Case | Observable result |
| --- | --- |
| An eligible learner opens the first reviewed week | The normal session surface serves each approved lesson with exact support and a real check. |
| The verification explanation omits revision or rerunning | An essential mechanism defect blocks approval or produces a visibly narrower reviewed unit. |
| The source sentence depends on precise adjacent context | An exact reviewed mapping passes. An unrelated, opposite or ambiguous context fails. |
| A critic marks a draft eligible for review | The draft has no serving authority until the owner approves the exact revision and check. |
| Source, context, or draft changes before approval or serving | The stale record is withheld and identifies a repair or revalidation path. |
| Two approvals race, a write fails, or a request is replayed | One exact approved revision, safe retry recovery, and no orphaned check or material activation. |
| A different owner requests the private draft or learner check answers | The workflow returns no private draft, answer key or review payload. |

Keep changed-behavior tests under the root test hierarchy and preserve cache inputs. Run `npm run check`, `npm run smoke`, and `npm run test:e2e` against the supported version and disposable PostgreSQL plus pgvector. Include the first-week run, test results, rejected counterexamples, used assumptions, and limitations in the handoff.
