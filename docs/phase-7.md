# Phase 7 — Autonomous profile consolidation

Historical implementation note: SQLite references describe the original release. The current runtime and tests use PostgreSQL; see [ADR 0011](adr/0011-postgres-migration.md).

ProfileConsolidator reconciles the current projection from recent trusted interaction evidence, removes inferred preferences unsupported by the last 30 days, drops expired inferred focus entries, recalibrates behavioural confidence, and retains all raw evidence and prior snapshots. Explicit declarations, exclusions, pause/remove tombstones and user corrections are never overwritten. A report describes the baseline profile version, interest and goal evolution since the prior report, stale inferences and expired focus removed, and actionable conflicts with evidence IDs.

Conflicts include explicit exclusions versus positive observed activity, explicit interest versus negative observations, uncertain mixed observations, and goals that overlap excluded concepts. The policy preserves the explicit choice, flags uncertainty rather than fabricating agreement, and lets the user correct signals or edit preferences/goals. The review UI exposes evidence and a manual consolidation action. Reports are snapshots: review again after changing the profile.

The local backend starts an idempotent UTC-day consolidation check on startup and checks hourly by default, only while the process is running. Set BAYMAX_CONSOLIDATION_INTERVAL_MINUTES=0 to disable, or 1–1440 to change check frequency. System events use a daily deterministic ID; concurrent or repeated checks do not duplicate evidence. Scheduled authority is internal only; user tokens may request manual consolidation, agent tokens cannot. No hosted background service is provisioned.

GET /api/v1/context/compact?limit=10&version=... returns a versioned downstream contract. Optional dimensions and their evidence samples are bounded, with explicit truncation metadata; hard exclusions, source exclusions and explicit restricted topic IDs are never silently truncated. Full context and evidence endpoints remain available. Consumers must respect exclusions and resolve candidate ancestry using the registry. Compact context is a deterministic representation, not an LLM summary.

Tests use a disposable SQLite database, simulate aging using server ingestion timestamps, verify exclusion precedence, conflict correction, historical snapshots and restart persistence, same-day job idempotency, and bounded context. Browser tests exercise consolidation and correcting a conflict through the real frontend/API/SQLite flow.
