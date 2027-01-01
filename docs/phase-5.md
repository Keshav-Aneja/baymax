# Phase 5 — Temporal and contextual intelligence

Context entries are versioned, evidence-backed, explicit or inferred. A focus refers to a canonical topic, a project can optionally refer to one, and a session may set a learning time budget and a temporary depth override. Explicit settings expire using server-assigned time and a bounded TTL, not a client-supplied clock. Clearing a context entry preserves its prior version and evidence. Current context evaluates expiry at retrieval; historical context uses the snapshot timestamp.

ActiveFocusAnalyzer detects at least two distinct recent meaningful observations in the last 48 hours and proposes a temporary focus for that topic. It does not mark it as a permanent preference. The interaction scope “temporary” explicitly avoids long-term behaviour aggregation. Inferred interests and signals decay out of effective context after 30 days without supporting evidence; explicit choices never decay. Excluded topics suppress both active focus and knowledge recommendations. A session depth override changes the effective value only, not stored long-term settings.

Context v5 exposes active context, ordered focus topic IDs and the current learning budget in minutes. Explicit session overrides prevail while active. Event types context.set and context.cleared are user-authorized; the inferred focus entry cannot overwrite an explicit or user-cleared entry. Durably stored entries can be inspected even after expiry. Thresholds are deterministic product defaults, not calibrated predictions.

Tests cover temporary observations, immutable history, explicit session override, clearing, time-expiry and inference freshness, plus real browser save/clear and effective context checks.
