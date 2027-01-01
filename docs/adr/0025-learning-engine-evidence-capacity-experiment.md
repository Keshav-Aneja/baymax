# ADR 0025 — Isolated evidence-capacity and stable-selection treatments

- **Status:** Accepted for offline candidate evaluation only. Legacy production defaults remain unchanged.
- **Date:** 2027-01-01

## Context

The learning benchmark shows metadata-only leads and repeated versions occupy scarce research slots. Work Order 02 distinguishes the availability of evidence from relevance, fixes unique-version allocation and removes generated-ID tie variability. The owner requested all work orders implemented and evaluated in sequence.

## Decision

- The composition root may select a typed, versioned internal learning treatment; no HTTP input, timer or environment flag can select it. The legacy default preserves existing Phase 0 behavior. Separate K-only, R-only, both, unique-slots, stable-selection and combined treatments enable paired offline ablations in disposable schemas. Ranking batches and decisions persist the treatment version at the first durable ranking write. Reusing a session key or trying to execute or hand off a run under a different treatment fails closed.
- Lead metadata remains available to general discovery. Evidence admission independently requires visible current permitted versions, valid provenance, no discovery-only marker and a usable, non-quarantined description segment; it does not grant rights or promote source-reported wording to empirical truth. SQL prefilter before bounded corpus scans is conservative and the application rechecks. Exact seed and remembered versions are revalidated; they compete by score rather than a guaranteed slot.
- For the unique-slots treatment, the initial question allocation is determined by the run envelope and dependency order with bounded reserved repair allowance. Local candidate scans are bounded metadata reads, not evidence extraction. Round-robin admission charges each newly selected scoped document version at most once in a run. A version may link to several actual matching question pools. The investigation and repair lease checkpoint atomically writes results, durable charged-version identities and usage; stale/out-of-scope versions fail settlement; unused local reservations return to the budget. No legacy active-run usage is backfilled. Model or external uncertain attempts remain charged under the prior accepted ADRs.
- Stable selection compares semantic goal keys, canonical source identity/version and normalized assertion rather than generated session IDs while preserving primary ranking scores and eligibility. This is not a level/learning-coverage judge.

## Alternatives

Keep legacy allocation, filter only after the top-K list, or combine all treatments without ablation. These alternatives cannot locate the causal loss and may hide available evidence, so retain them only as controls.

## Consequences

Migration 13 adds only a candidate charged-version ledger with run and immutable-document-version foreign keys; legacy records do not require updates. Exact attribution, contradiction, scope, lease, budget and source rights safeguards remain authoritative. Candidate outputs are for isolated offline evaluation; the new learner-facing rollout requires later work orders and explicit promotion. Selection and coverage gains must be measured, not assumed. Rollback selects the legacy treatment only for new work and preserves version-pinned candidate records; a disabled candidate validator cannot serve those records as legacy.
