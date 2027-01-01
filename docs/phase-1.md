# Phase 1 — Foundation and contracts

Historical implementation note: SQLite references describe the original release. The current runtime and tests use PostgreSQL; see [ADR 0011](adr/0011-postgres-migration.md).

The user intelligence engine models preference, goal, knowledge, behaviour, temporary context and exploration independently. At this stage only preference representation and raw evidence ingestion are implemented; the other dimensions start empty, not guessed. Later engines consume a versioned context rather than query database tables.

## Data and invariants

- Canonical topic/concept registry: immutable ID, labels and globally unique normalized aliases; optional parent must already exist, so cycles cannot be introduced. No automatic taxonomy agent.
- Evidence: immutable user-scoped event ID, occurrence and ingestion times, server-derived actor, validated payload, policy outcome and profile version. A transaction deduplicates same ID/actor/payload and rejects altered reuse (409).
- Profile version: immutable zero-based snapshots. Explicit declarations and supported inferred proposals create a new version; raw interactions and blocked proposals do not. Old snapshots contain exactly their original preferences and provenance. Topic metadata in a context is immutable and limited to referenced topics/ancestors.
- Policy: agent bearer credentials cannot declare preferences or register topics. An inference needs existing same-user, same-topic interaction evidence; confidence is not a preference score. Any explicit declaration (including neutral/excluded) blocks automatic replacement, regardless of confidence. Blocked proposals are still evidence. Phase 1 does not infer knowledge from reading or automatically produce any inference.
- Context builder: contractVersion 1, profile version, referenced registry records, evidence IDs. Retrieve any existing version; missing versions 404. Retrieve evidence by ID for provenance.
- Durable storage: SQLite WAL, foreign keys, busy timeout and BEGIN IMMEDIATE; the event ledger and profile snapshot are written in one transaction. A process crash cannot commit half a change. Intended for a single local process/workspace, not distributed execution.

## API

All /api/v1 endpoints require `Authorization: Bearer <token>`. The identity and actor are derived on the server, never accepted in JSON. A different access token enables the agent role. The only unauthenticated endpoint is /api/health. Token access is for a local trust boundary; a hosted service needs real authentication, authorization, rate limits, and a privacy/export/deletion lifecycle.

| Method | Route | Role | Purpose |
| --- | --- | --- | --- |
| GET | /api/health | any | readiness |
| GET | /api/v1/topics | both | registry |
| POST | /api/v1/topics | user | register canonical topic/concept |
| GET | /api/v1/topics/resolve?q=... | both | normalized exact lookup |
| POST | /api/v1/events | both (type restricted) | collect/record or propose |
| GET | /api/v1/evidence?limit=100 | both | recent evidence, max 500 |
| GET | /api/v1/evidence/:id | both | provenance |
| GET | /api/v1/profile/versions | both | version history |
| GET | /api/v1/context?version=0 | both | current or historical context |

Example: register `{"id":"database-internals","label":"Database internals","kind":"topic","aliases":["DB internals"]}` with the user token, then post `{"id":"event-001","type":"preference.declared","topicId":"database-internals","value":"interested","occurredAt":"2027-01-01T00:00:00Z"}`. An exact replay returns the original outcome and version with duplicate true; altered content with the same event ID conflicts. Agent inference requires type preference.inferred, confidence between 0 and 1, and evidenceIds referencing existing interaction records.

## Evaluation and acceptance

The automated HTTP acceptance suite exercises authentication, role enforcement, input validation, event replay/idempotency, conflicting replay, missing evidence, explicit exclusion protection, versioned context retrieval, provenance, user-scoped reads, and restart persistence. Registry tests cover unique aliases, parents and immutable historical context. These are deterministic policy and data integrity checks, not subjective LLM evals.

## Later phases

2. Explicit preference intelligence: natural-language interpretation, topic resolution, goals and user controls.
3. Behaviour intelligence: extract uncertain signals from interactions.
4. Knowledge intelligence: concept-level assessment evidence; reading is not mastery.
5. Temporal/context intelligence: temporary priorities, expiry and time budgets.
6. Curiosity/exploration: adjacent topic hypotheses, exploration budget.
7. Consolidation: contradiction resolution, uncertainty calibration and compact contexts.

Discovery, curator, ranker, research and learning planner will be separate consumers. No external source fetchers, LLMs, background jobs, agent framework, public deployment or personal data imports in Phase 1.
