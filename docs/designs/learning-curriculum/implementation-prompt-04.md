# Implementation prompt — Work Order 04

Copy this Markdown into the implementation session.

## Assignment

Implement [Work Order 04, Research for upcoming sessions](04-session-research.md). Prepare criterion-scoped evidence and resources for a bounded set of confirmed near-term study days. Start with the authorized local corpus. Reuse the existing gateway and approval path for optional public follow-up. Return a traceable reason when a lesson's essential criterion remains unresolved.

Read [AGENTS.md](../../../AGENTS.md), [backend architecture](../../backend-architecture.md), the [ADR index](../../adr/README.md), [ADR 0027](../../adr/0027-targeted-retrieval-and-durable-criterion-repair.md), [ADR 0033](../../adr/0033-authorized-fulltext-and-version-provenance.md), [ADR 0035](../../adr/0035-capability-routed-research-orchestration.md), [ADR 0036](../../adr/0036-claim-verification-and-revalidated-research-memory.md), and [proposed ADR 0041](../../adr/0041-curriculum-session-research-briefs.md). Verify the curriculum, reviewed authoring, and learner progression handoffs. Trace current targeted search groups, permissions, provider planning and ledgers, and source evidence checks.

## Pilot and controls

- Use the upcoming two bot curriculum study days by default, subject to configured caps and an explicit preparation request. Pair the duplicate-event criterion with a worked example, and pair the event lifecycle criterion with a foundational explanation or diagram. Include an optional media lead with an official origin but no inspected transcript.
- Freeze matched source snapshots and label cases before running the candidate. Include evidence absent from the permitted corpus, available but missed by retrieval, retrieved but excluded from selection, and selected but insufficiently explained. Add conflicting passages, duplicate lineage, outdated source versions, and at least one strong baseline result to preserve.
- Compare against current research at equal maximum calls, document and candidate budgets, and time. Record availability, verified support, review delivery and resource level fit separately. Use replayed provider fixtures for authorized query and acquisition tests.

## Implementation sequence

1. **Derive private briefs.** Project the current confirmed objective and essential criteria from the curriculum into a small owner-scoped brief. Pin objective and curriculum revisions, level, source hints and reference IDs, time and provider budgets, policy, and eligible source constraints. Build questions around observable criteria. Keep learner history, private goals and unpublished work inside the private context.
2. **Assemble local evidence first.** Reuse existing search groups, bounded versioned reads, source verification and revalidated memory. Keep selection summaries separate from exact support. Deduplicate source versions and preserve lineage. Expose a learner-safe action for unresolved essential criteria and keep resource leads distinct from support. Each selected resource should explain its use in the session and point to the relevant section when known.
3. **Stage explicit public follow-up.** Use the existing routing plan and make its exact outbound query inspectable before approval. Check that the approved query, provider, capability, budget and declared inputs all match. Keep discovery, authorization to acquire exact full text, and evidence admission as separate steps. Run provider integration checks through the authorized replay layer.
4. **Bind and settle durably.** Use an idempotent scoped brief/attempt binding and existing ledgers for reservations. Execute provider work outside PostgreSQL transactions. Commit valid evidence observed under its original revision. Re-evaluate eligibility for the current objective if it changed before completion. Reject cross-owner bindings, stale scope, changed input on retry, forged locators, and resource links presented as verified evidence.
5. **Measure and hand off.** Report criterion coverage at availability, retrieval, selection, and reviewed delivery stages. Include counts and denominators for ready, blocked, and deferred sessions, duplicate versions, explicit approvals, elapsed time, and token/provider usage. Separate local, replayed, and any separately authorized live measurements. Identify a recurring credible residual gap before proposing Work Order 05.

## Required acceptance cases

| Case | Observable result |
| --- | --- |
| Local authorized packet is sufficient | A reviewed author can prepare the upcoming session without an outbound provider call. |
| A relevant resource is only a metadata or media lead | The suggestion can be supplemental and does not satisfy the essential criterion. |
| A source or goal changes while preparation runs | Old work remains versioned and the current session refuses stale delivery. |
| Planner proposes an unapproved outbound query or acquisition | Provider dispatch stays at zero. An explicit action explains the needed approval. |
| Two sessions refer to the same scoped evidence or request is replayed | The workflow preserves distinct promises while deduplicating eligible reads or reservations. |
| Source content tries to authorize a new query or inject a tool instruction | Existing authority and scope remain the only bases for dispatch. |
| Coverage cannot be established within the approved limits | Exact unresolved criteria and reasons reach the owner and the lesson gate. |

Add focused root tests for authorization, privacy, replay, stale versions, and cancellation or settlement failures. Run `npm run check`, `npm run smoke`, and `npm run test:e2e` against the supported runtime and disposable PostgreSQL plus pgvector. Handoff the matched results and the evidence-backed entry decision for Work Order 05.
