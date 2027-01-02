# Architecture decision records

These records are the authoritative architectural decisions for Baymax. The [engineering guide](../backend-architecture.md) describes how the current implementation applies them.

| ADR                                                              | Decision                                                                           | Status                             |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------- |
| [0001](0001-modular-monolith.md)                                 | Modular monolith, feature ownership and dependency direction                       | Accepted                           |
| [0002](0002-effect-runtime.md)                                   | Effect services, typed failures, and synchronous SQLite transaction boundaries     | Partially superseded by 0011       |
| [0003](0003-flat-feature-structure.md)                           | Flat feature folders with explicit role suffixes                                   | Accepted                           |
| [0004](0004-testing-and-cache-inputs.md)                         | Separate test hierarchy and explicit cache inputs                                  | Accepted                           |
| [0005](0005-typescript-quality-gates.md)                         | Strict TypeScript, schema-first contracts and quality gates                        | Accepted                           |
| [0006](0006-external-services-and-agent-client.md)               | External API service and one reusable AI client                                    | Accepted                           |
| [0007](0007-validators-and-mappers.md)                           | Dedicated boundary validators and pure mappers                                     | Accepted                           |
| [0008](0008-knowledge-corpus.md)                                 | Knowledge corpus and secure public source acquisition                              | Storage clause superseded by 0011  |
| [0009](0009-derived-learning-intelligence.md)                    | Derived learning objectives and evidence                                           | Accepted                           |
| [0010](0010-discovery-orchestration.md)                          | Bounded discovery orchestration                                                    | Accepted                           |
| [0011](0011-postgres-migration.md)                               | PostgreSQL and pgvector migration                                                  | Accepted                           |
| [0012](0012-research-foundation.md)                              | Research ranking and bounded run allocation                                        | Accepted                           |
| [0013](0013-bounded-research-execution.md)                       | Checkpointed and bounded research execution                                        | Accepted                           |
| [0014](0014-claim-level-evidence.md)                             | Exact passage provenance and conservative knowledge atoms                          | Accepted                           |
| [0015](0015-cross-source-synthesis.md)                           | Canonical synthesis and post-research ranking                                      | Accepted                           |
| [0016](0016-adaptive-gap-resolution.md)                          | Bounded adaptive gap resolution                                                    | Accepted                           |
| [0017](0017-personalized-knowledge-packages.md)                  | Personalized evidence-qualified knowledge packages                                 | Accepted                           |
| [0018](0018-research-memory.md)                                  | Scoped cumulative research memory and freshness                                    | Accepted                           |
| [0019](0019-research-orchestration-and-handoff.md)               | Durable research cycles and qualified Layer 4 handoff                              | Accepted                           |
| [0020](0020-research-evaluation-baseline.md)                     | Independent reproducible research evaluation baseline and zero-cost fixture policy | Accepted                           |
| [0021](0021-opt-in-semantic-evaluation.md)                       | Independent opt-in semantic judgment with bounded provider use                     | Provider choice superseded by 0022 |
| [0022](0022-opencode-go-decision-judge.md)                       | OpenCode Go decision model, entitlement preflight and allowance limits             | Accepted                           |
| [0023](0023-research-quality-remediation.md)                     | Scoped conflict, claim relevance, source omission and benchmark auditability       | Accepted                           |
| [0024](0024-research-gateway.md)                                 | Bounded Research Gateway and discovery-only references                             | Accepted                           |
| [0025](0025-learning-engine-evidence-capacity-experiment.md)     | Isolated evidence-capacity and stable-selection treatments                         | Accepted (offline only)            |
| [0026](0026-learning-objective-snapshots-and-shadow-coverage.md) | Immutable private objective plans and shadow criterion coverage                    | Accepted (offline only)            |

| [0027](0027-targeted-retrieval-and-durable-criterion-repair.md) | Targeted local search and guarded criterion repair | Accepted (offline only) |

| [0028](0028-reviewed-lesson-selection-and-private-handoff.md) | Reviewed whole-unit selection and fail-closed learner handoff | Accepted (offline only) |

| [0029](0029-owner-reviewed-material-and-session-boundaries.md) | Owner-reviewed material and session boundaries | Accepted (offline only) |
| [0030](0030-offline-acquisition-experiments.md) | Offline acquisition experiments | Accepted (offline only) |
| [0031](0031-bounded-offline-research-advisor.md) | Bounded offline research advisor | Accepted (offline only) |
| [0032](0032-scholarly-metadata-and-publication-warnings.md) | Scholarly metadata, bounded citation graph and publication warnings | Accepted (candidate; opt-in) |

| [0033](0033-authorized-fulltext-and-version-provenance.md) | Authorized full-text acquisition and version-bound provenance | Accepted (candidate; opt-in) |

| [0034](0034-engineering-signals-and-source-lineage.md) | Engineering and emerging knowledge signals, source lineage | Accepted (candidate; opt-in) |
| [0035](0035-capability-routed-research-orchestration.md) | Capability-routed research orchestration | Accepted (candidate; opt-in) |
| [0036](0036-claim-verification-and-revalidated-research-memory.md) | Claim verification and revalidated research memory | Accepted (candidate; opt-in) |
| [0037](0037-frozen-research-evaluation-and-routing-optimization.md) | Frozen research evaluation and routing optimization | Accepted (candidate) |
| [0038](0038-versioned-learning-curricula.md) | Versioned curricula above session planning | Proposed |
| [0039](0039-reviewed-lesson-drafts.md) | Instructional drafts and critique before owner approval | Proposed |
| [0040](0040-outcome-guided-curriculum-progression.md) | Reviewed learner evidence guides curriculum progression | Proposed |
| [0041](0041-curriculum-session-research-briefs.md) | Private session briefs guide authorized research | Proposed |
| [0042](0042-observation-guided-research-repair.md) | Observation-guided repair within the existing lifecycle | Proposed |

## How to use these records

Before changing architecture, read this index and the relevant accepted ADRs. Accepted decisions apply to all human and automated contributors. If a user requests a conflicting change, articulate its tradeoff, obtain their decision, and record the replacement ADR and superseded record before changing the implementation. Do not silently weaken architectural gates. Add a numbered ADR for a new consequential decision; do not use ADRs to document each routine implementation detail or bug fix.

New records should contain Status, Date, Context, Decision, Alternatives and Consequences. Include verification or migration notes where appropriate. Keep accepted records as history; mark a replaced decision Superseded by the new ADR. Link changes in the implementing commit or pull request.
