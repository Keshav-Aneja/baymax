# Baymax learning curriculum implementation plan

**Status** — Proposed work orders. Each order has its own acceptance evidence and can be reviewed independently.

Baymax should help a learner reach a demonstrable outcome across multiple sessions. Its existing research pipeline provides versioned evidence and reviewed handoff. This plan adds a curriculum, a teaching workflow, and a way to change the next session based on what the learner can do.

| Order | Work order | Entry condition | Deliverable |
| --- | --- | --- | --- |
| 01 | [Curriculum before research](01-curriculum-planning.md) | Existing learner context and objective plans | Editable multi-week roadmap and a detailed first study week |
| 02 | [Reviewed lesson authoring](02-reviewed-lesson-authoring.md) | 01 and fixed authorized evidence | First week served through the reviewed session path |
| 03 | [Learner progression](03-learner-progression.md) | 02 and reviewed checks | Evidence-guided next session and a learner-value evaluation |
| 04 | [Research for upcoming sessions](04-session-research.md) | 01–03 and a fixed-evidence baseline | Criterion-scoped resource packets and an acquisition loss trace |
| 05 | [Bounded research adaptation](05-bounded-research-adaptation.md) | 04 and a recurring verified research gap | Matched experiment for one observation-guided repair action |

The first release milestone is an editable roadmap, a reviewed first week, and an evidence-guided next session. Orders 04 and 05 test how to scale preparation after that learner-facing workflow is established.

## Copy-ready implementation prompts

| Work order | Implementation prompt |
| --- | --- |
| 01 | [Curriculum planning](implementation-prompt-01.md) |
| 02 | [Reviewed lesson authoring](implementation-prompt-02.md) |
| 03 | [Learner progression](implementation-prompt-03.md) |
| 04 | [Session research](implementation-prompt-04.md) |
| 05 | [Bounded research adaptation](implementation-prompt-05.md) |

## Pilot

Use the broad request to learn how agents differ from persistent bots and how to build a small bot team. The first week's project is a local, read-only worker that wakes on a synthetic event, accepts work durably, deduplicates repeated events, and finishes after the initiating client disconnects. A later milestone is a bounded team running on synthetic tasks with verified output and explicit escalation. The roadmap can span 16 weeks when the learner has time for that scope. The end-to-end product pilot covers one week.

Use the verification loop, KV caching, and introductory quarks as development probes for a procedure, a quantitative tradeoff, and a foundational explanation. Reserve different topics for held-out evaluation. Freeze the task and rubric versions before running a comparison. The source fixture, the reviewer's rubric, and the learner's result measure different things.

## Common implementation constraints

- Use the existing Effect service boundaries, owner-scoped repository ports, and composition root. Keep public contracts additive and parse every boundary. Provider calls use the shared clients and occur outside database transactions.
- Start with a locally configured candidate and deterministic fixtures. Treat activation, live model or provider use, and changes to accepted ADRs as separate decisions.
- Keep the curriculum revision, session objective revision, evidence version, material revision, and learner attempt binding inspectable. A newer plan may schedule future work without rewriting those bindings.
- For each implementation handoff, record the tests, results, remaining gaps, and rollback behavior. Run `npm run check`, `npm run smoke`, and `npm run test:e2e` with the supported runtime and a disposable PostgreSQL database.

See the [learning-value diagnosis](../../evaluations/baymax-learning-value-and-agent-harness-proposal.md), [previous learning engine work orders](../../../Baymax-learning-engine-specs/README.md), [backend architecture](../../backend-architecture.md), and [ADR index](../../adr/README.md).
