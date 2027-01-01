# Baymax learning engine | Implementation guide

Eight work orders for the proposal dated 1 January 2027. Baseline checkout `E:\baymax` at `93f70f7`. The report in `docs/evaluations/phase-1-real-world-benchmark.md` evaluates `7bc7000`. Only the report changed between those commits. Keep the [original proposal](../Baymax-learning-engine-proposal.md) unchanged. The specifications are a proposed implementation design. They confer no permission to change an accepted ADR, spend money, send private data or contact a new provider.

## Assign one work order at a time

| Order | Work order | Requires | Deliverable | Engineering days |
|---|---|---|---|---|
| 01 | [Benchmark and loss tracing](01-benchmark-and-loss-tracing.md) | Clean baseline | Frozen control, decision trace and counterexamples | 3–5 |
| 02 | [Evidence slots and stable selection](02-evidence-slots-and-stable-selection.md) | 01 | Evidence-only capacity, coordinated reservations and stable ties | 3–5 |
| 03 | [Objectives and shadow coverage](03-objectives-and-shadow-coverage.md) | 02 | Versioned promises, criteria, no-run outcomes and independent shadow verdicts | 5–8 |
| 04 | [Targeted retrieval and gap repair](04-targeted-retrieval-and-gap-repair.md) | 03 | Question-specific evidence and bounded local repair | 5–8 |
| 05 | [Lesson selection and handoff](05-lesson-selection-and-handoff.md) | 04 | Coherent units and independently validated delivery states | 5–8 |
| 06 | [Learner journey and recommendations](06-learner-journey-and-recommendations.md) | 05 | One end-to-end lesson, assessment, feedback and next action | 6–10 |
| 07 | [Authorized source experiments](07-authorized-source-experiments.md) | 01–06 and acquisition losses | Separate paired experiments for public queries and source access | 3–6 each |
| 08 | [Semantic advisor experiments](08-semantic-advisor-experiments.md) | 01–06 and planning or ranking losses | Optional structured advice and measured fallback | 4–8 each |

01–06 are the core sequence. 07 and 08 are independent optional experiments. Their numbering is local to this pack. Existing repository phases, in particular scholarly graph Phase 2, are separate. Estimates assume one engineer familiar with the code and exclude annotation, licensing and study duration.

### Copy this assignment into a fresh coding session

> Implement only work order NN in this pack against the current Baymax checkout. Read this guide, that order, the root AGENTS.md, docs/backend-architecture.md, docs/adr/README.md and the applicable accepted ADRs. Check the previous order's handoff and current symbols before editing. Treat existing owner, provenance, quota and compatibility rules as hard requirements. Start by reproducing the target behavior. Implement the numbered steps in order, adding the specified tests. Run focused checks and all common gates. Report evidence using the handoff template below. Do not implement the next order, change historical reports, or enable live calls.

## Product invariant

The introductory quark pilot delivered two advanced mixing claims and passed because the package was attributable and nonempty. A lesson must additionally help this learner achieve a stated outcome. A facet is one independently assessable outcome. A criterion is one required relationship, condition or observation within it. Track these separately throughout.

1. The parent goal includes every explicit requested outcome, including backlog.
2. The planned session promises a subset **before** seeing the results.
3. Research support counts admissible evidence for the criteria.
4. Delivered coverage counts only what survives selection and verification.
5. Learning requires graded evidence from the learner. Reading, clicks and a ready handoff never establish mastery.

Preserve order and scope. A shorter promised first lesson can finish with a parent backlog. If research loses part of the promise, report partial or blocked. No run is still an outcome to measure.

## Common code map

All paths in the orders are repository relative. Use these directory prefixes when a file is abbreviated. Files explicitly called new are proposed.

| Prefix | Directory |
|---|---|
| K | `packages/knowledge-opportunity-engine/src/modules/` |
| R | `packages/research-curation-engine/src/modules/` |
| U | `packages/user-preference-engine/src/modules/` |
| C | `packages/contracts/src/` |
| P | `packages/persistence/src/modules/` |
| A | `apps/backend/src/modules/` |
| F | `apps/frontend/src/modules/` |
| T | `tests/support/research-evaluation/` |

Each engine's ports are in its own `src/ports/`. Use public subpath exports from package manifests. Keep API/row parsing in scoped validators, boundary mapping in mappers, rules in pure policies, and workflows in Effect services with Clock, typed failures, bounded concurrency and resource release. Compose adapters in `apps/backend/src/bootstrap/runtime.ts`. Only server clients use `@baymax/clients/http` or `@baymax/clients/agent`. Never hold a transaction open over a remote call. Apply ADRs 0001–0007 and 0011 throughout.

### Contract and rollout conventions

- Field lists specify strict Zod objects. Reuse C `user-preference-engine/identity.ts` Id (1–120, alphanumeric first, then letters/digits/underscore/hyphen), IsoTime and canonical schemas. Use `z.infer`, exhaustive tagged unions, finite numbers, nonnegative integer counts, trimmed nonempty text and bounded arrays. Reject duplicate IDs and foreign references. Symbols such as `owner` mean the authenticated runtime user ID, never a body field. Keep internal shapes separate from public responses. Preserve HTTP v7 and the existing v1 handoff schema.
- Stable private IDs use the existing SHA-256 helper style over ordered JSON tuples with a domain prefix. Normalize text with NFKC, trim, collapse whitespace and lowercase for identity only. Preserve original text, polarity, quantities and offsets. Sort unordered sets, preserve teaching order, include owner scope for private identity. Never rank on an ID derived from a run.
- Use test-time injection through the runtime for experiments. Compare separate isolated schemas for any two arms that change persisted behavior. No request header, prompt, client switch or timer can turn experiments on. Persist the policy version with each experimental run at the first durable write. Resume with that version or fail closed. New behavior that changes an accepted decision requires a numbered ADR, the owner's decision on conflicts and an index update before activation. Take the next unused numbers. The baseline ends at ADR 0024 and migration 12.
- Keep defaults compatible while evaluating. Start with offline experiments and read-only shadow verdicts. Enable the new learner surface only for a deliberately configured cohort after 05–06. Keep new visibility gates on existing experimental records even when rolling back. Disable serving these records if their validator is unavailable. Never downgrade a blocked result to the old permissive decision.
- Add migrations through `packages/persistence/src/postgres/schema.migration.ts`, preserving old SQL and the migration lock. SQL sketches use the next free version when merged. Implement each new operation in the consumer port and connection-bound adapter. Decode every stored row. On idempotent insert conflict, compare the saved immutable payload with the intended identity and semantics. Reject divergence. Do not suppress integrity errors or reissue uncertain remote attempts.
- Changes in source version, source permissions, confirmed edges or effective exclusions can invalidate a result even if a profile version is unchanged. Recheck at selection, commit and serving. Old profiles, missing evidence and unauthorized records cannot be rescued by a cached decision. Never put learning plans, learner labels or private text into public memory or telemetry.

## Local verification

Use Node 24 or newer, the lockfile and npm version from `package.json`. The review shell had Node 23.5 and no installed dependencies. Recheck the implementation environment. Use an authorized disposable PostgreSQL 17 database with pgvector and `BAYMAX_TEST_DATABASE_URL`. Never print the URL. Use the existing disposable schema lifecycle. Install Chromium for browser tests. Do not point tests at production.

```powershell
node --version
npm --version
if (-not $env:BAYMAX_TEST_DATABASE_URL) { throw "Disposable test database URL required" }
npm ci
npx playwright install chromium
npm run test:unit
npm run test:integration
node --import tsx scripts/evaluate-research.mts --baseline docs/evaluations/phase-0-quality-fixes.json
npm run check
npm run smoke
npm run test:e2e
git diff --check
```

Install only when needed. Each order also specifies a focused command. Run from repository root. Keep tests in `tests/{unit,integration,e2e}/<engine>/` and fixtures in `tests/support/<engine>/`. The backend Turbo inputs already include unit, integration and support. Preserve these and add any new root test inputs if needed. A missing prerequisite means unverified. Never replace a failed gate with a smaller one. The guide itself requires no installation.

## Common promotion gates

1. Preserve the 20-case deterministic Phase 0 definitions and immutable reports. Check both baseline and candidate paths. Require 56/56 essential findings extracted and delivered, 63/63 exact citations, essential-source recall 58/58, precision at least 60/62, 60/60 questions with records and zero warnings or safety violations. Questions with records are not answered questions. The historical fixtures contain no reviewed learner materials. Compare their research artifacts under each candidate research policy before the extra learner check. Run the full learner gate separately against reviewed examples and require an explicit no-check response for missing materials. Never silently score a shadow artifact as delivered to a learner. Report and investigate stricter-gate conflicts without weakening either suite.
2. No blocked/private material, budget overrun, unsupported statement, stale evidence or known critical false-ready case. No pilot-specific production logic. In S1 retain each same-revision S0 essential under matched budgets, or document a reviewed superseding conflict. Report every no-run, partial, blocked and failed case.
3. Use 12 development and at least 24 locked topics in multiple fields for screening. Split topic families and sources. Independent reviewers prelabel required criteria, acceptable alternatives, permitted evidence, prior knowledge and difficulty. Blind and randomize outputs. Retain individual ratings, disagreement and adjudication. Keep hidden labels out of all planner, research and writer inputs. Freeze thresholds before unlocking. Report paired topic-level differences and cluster bootstrap intervals, subgroup counts and resource deltas. Expand the holdout before broad rollout if improvement is inconclusive.
4. Proposed product targets from the proposal are at least 90% independently useful among ready, at least 80% useful delivery among answerable sessions, and +15 percentage points in macro delivered essential coverage against equal budget. Predeclare a headroom adjustment on development data if needed. No decline in beginner answerable delivery. Aim for at most 20% added local p95 with separately measured network time. No extra external or model spend by default. Report unmeasured targets separately from passing engineering tests.

## Handoff template for each order

```text
Work order, base revision, resulting revision or uncommitted files
Prerequisites and ADR decisions applied
Changed files, public exports, migrations and policy versions
Failing example before / observed behavior after
Commands, actual results and unrun gates with reasons
Dataset digest, arm IDs, paired counts, losses, budget and latency
Safety, authorization, retry, rollback and compatibility evidence
Remaining limitations, switch state, rollback action
Next order's inputs, locations and unresolved decisions
```

Do not place secrets, provider payloads, private goals or personal identifiers in the handoff. Distinguish implementation complete, experiment complete and approved for rollout.
