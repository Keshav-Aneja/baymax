# ADR 0019: Durable research cycles and qualified Layer 4 handoff

**Status:** Accepted

**Date:** 2027-01-01

## Context and decision

Compose the existing Effect services rather than duplicating research logic in API handlers or schedulers. A personalized cycle owns a persisted request ID, profile version, ranking checkpoint, run IDs, per-run results and bounded quota. A renewable, per-learner PostgreSQL lease prevents overlapping cycles and stale commits. A cycle-specific ranking idempotency key avoids double allocation if interrupted between ranking and checkpointing. Resume unfinished research from the already persisted stage state. Process at most two runs concurrently and isolate stage errors; curate a balanced session from eligible runs only. No new model spending by default: any model-assisted cycle explicitly opts in and uses the existing per-run conservative token and tariff reservations.

Continuous maintenance performs bounded memory review and package revalidation rather than model calls. Both research timers default off. The final handoff critic checks persisted atom/claim/reference identity, contradictory source passages, exact attribution, scope, current source versions, learner context, package time budget and completed-run status. The handoff contains the versioned package only when all gates pass. Qualification never implies independent empirical validation, and writing/publishing teaching content belongs to Layer 4.

## Alternatives and consequences

Do not treat a queue retry as permission to repeat paid provider calls, ship an unverified model output, or count source attribution as truth. Keep operational metrics, explicit user feedback and evaluation separate from learner profiles. A too-long feedback signal can reduce the next personalized cycle's time target, without modifying the user's preferences. Other feedback is retained for calibration rather than making silent preference changes. Attribution coverage and budget metrics are not a measured improvement in real learning or provider billing. Real PostgreSQL, restart, provider fallbacks, browser interactions and synthetic quality-gate tests validate implementation boundaries.
