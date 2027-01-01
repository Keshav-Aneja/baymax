# Phase 2 — Explicit preference intelligence

Historical implementation note: SQLite references describe the original release. The current runtime and tests use PostgreSQL; see [ADR 0011](adr/0011-postgres-migration.md).

Baymax now supports a user-controlled explicit preference workflow. The system does not infer unseen preferences or mastery, and no model can mutate the profile directly.

## Flow

1. Enter a natural-language instruction.
2. The interpreter proposes typed changes and warnings. The topic resolver maps exact canonical IDs, labels and aliases; no fuzzy/model-proposed match silently replaces a topic.
3. Review, edit or discard each proposed change. Add manual changes as needed.
4. Apply as a single user-authorized, idempotent event. The store checks the version the review was based on, resolves/registers topics, updates active state, persists the original instruction and confirmed changes as evidence, and writes one immutable profile snapshot transactionally.
5. Downstream engines read the v2 context. The effective view excludes inactive/neutral/explicitly excluded interests and goals under excluded topics, while the profile retains provenance, history and removed-interest tombstones.

Example:

> I want to learn more about AI agents, particularly verification and reliability. Avoid generic AI news. Prefer technical content and practical examples.

The local interpreter offers AI agents, agent verification and agent reliability; excludes generic AI news; sets technical content depth and practical style. All are reviewable, not assumed facts. Goal syntax: “Goal is to master database internals.” Source syntax: “Prefer publications: Quanta Magazine.” The rule interpreter is deterministic, bounded English grammar. Unrecognized or ambiguous clauses produce warnings instead of silently guessing. It is not general-purpose natural-language understanding.

## Model and topic resolution agents

`PreferenceInterpreter` is the provider-independent contract; `RuleInterpreter` is the default offline implementation. `ModelInterpreter` optionally accepts an OpenAI-compatible chat-completions endpoint (for example a local model server). Its output is validated against the same Zod schema. The model cannot execute tools, update the registry or commit profile changes. Only the provided instruction is sent, and only when the user explicitly chooses the configured model on the screen.

Optional server environment (don't commit credentials):
- `BAYMAX_MODEL_URL` = provider base URL ending in /v1 (HTTPS or loopback HTTP only).
- `BAYMAX_MODEL_NAME` = configured model name.
- `BAYMAX_MODEL_KEY` = optional server-side credential.

A live provider is not required for local testing and was not configured or called for this implementation. The adapter is tested with a synthetic response including rejection of malformed output. Model accuracy evaluation on a real provider remains a separate step. Unsupported input always remains editable in the manual review. The `TopicResolver` uses the immutable existing registry; new topics are registered only on apply, in the same transaction. Slugs have deterministic hash suffixes to prevent distinct normalized names from accidentally colliding.

## Contracts and policy

- Interest status: active, paused or removed. Priority low/normal/high. Learning mode learn, mastery, awareness, exploration, practical or temporary. Explicit tombstones block agent proposals from reviving a removed interest. Pausing/removing an interest also pauses/removes its linked goals; resuming the interest does not silently resume a goal.
- Goals: separate objective and mode per topic, independently editable and status-controlled.
- Sources: prefer, exclude or neutral by author, publication or platform; neutral clears the effective filter.
- Content depth (nullable), preferred format list and preferred style list. Empty arrays clear their effective preferences.
- Profile snapshot history survives a restart; Phase 1 snapshot fields are defaulted during reads, without mutating the stored snapshot.
- An explicit exclusion wins over descendant interests and goals in the effective context. Consumers must enforce the returned exclusion IDs during ranking/discovery; no ranker is built here.
- Actor is derived from tokens. Agent credentials cannot interpret or apply user instructions. The updated context returns contractVersion 2, so consumers should use the v2 contract rather than assume every item in profile.preferences is active.
- A stale base version returns 409 without partially writing anything. Exact event retry returns its original result. An altered payload under an existing ID conflicts.

## API additions

| Method | Route | Purpose |
| --- | --- | --- |
| GET | /api/v1/preferences/capabilities | Report optional model availability (user only) |
| POST | /api/v1/preferences/interpret | {input, useModel?}; returns changes/warnings/baseVersion/interpreter, no writes (user only) |
| POST | /api/v1/events | Existing endpoint accepts preferences.reviewed event with expectedVersion, sourceText, changes, id, occurredAt (user only) |
| GET | /api/v1/context | v2 profile, evidence IDs, topics and effective preferences/goals/sources/content; current or historical version |

## Verification

```sh
npm ci
npm run check
npx playwright install chromium
npm run test:e2e
```

The HTTP acceptance suite tests no writes during interpretation, alias resolution, rejection of stale/invalid/unauthorized batches, replay, exclusion precedence, lifecycle controls, evidence and restart persistence, old snapshot compatibility and mocked model response validation. The Playwright desktop and mobile Chromium projects use fresh temporary SQLite data and synthetic instructions to exercise the actual Vite UI/API, including changing proposed priority, applying, pausing/resuming/removing, historical context, evidence and canceling a review. No device or remote provider credentials are needed.

Phase 3 remains behavioural intelligence: extracting and evaluating inferred signals rather than simply collecting them.
