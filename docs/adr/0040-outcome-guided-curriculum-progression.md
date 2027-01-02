# ADR 0040 — Reviewed learner evidence guides curriculum progression

- **Status** — Proposed for the local curriculum candidate.
- **Date** — 2027-01-02

## Context

The learning session engine records authoritative assessment results and recognizes a fresh check for the same outcome as a transfer attempt. A curriculum needs a durable reason for advancing, offering a bridge, or scheduling another practice task.

## Proposed decision

Learning Sessions produces a versioned progression decision grounded in reviewed outcome evidence. Knowledge Opportunity applies that signal to future study days using curriculum revision concurrency checks. Preserve the existing shared assessment authority and session bindings. Keep reviewed pilot observations and offline study results scoped to the curriculum unless a separately accepted assessment policy admits them to shared knowledge.

## Alternatives

Advancing by elapsed days provides a useful comparison arm. Treating a completed session or a fresh item ID as proof of mastery can skip needed preparation and overstate learning.

## Consequences

Recommendations can be replayed and investigated by their input evidence and policy version. Rollback restores fixed or current session recommendations for new activity while preserving recorded attempts and curriculum revisions. This proposal builds on ADRs 0026 and 0029.

[Implementation design](../designs/learning-curriculum/03-learner-progression.md)
