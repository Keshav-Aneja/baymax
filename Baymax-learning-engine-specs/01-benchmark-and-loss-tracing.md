# 01 | Freeze the baseline and locate missing answers

[Implementation guide](README.md) · [Next](02-evidence-slots-and-stable-selection.md)

**Assignment** — Build a reproducible offline evaluation harness. Finish when an engineer can tell which stage lost each required answer. Leave production defaults and historical reports unchanged. Read the guide, benchmark §§2–6 and 8–11, `docs/evaluations/README.md`, ADRs 0020–0024 and `tests/README.md`.

## 1. Record a trustworthy control

Run the unchanged Phase 0 command in the guide before editing. Save the output separately with the Git revision, clock, Node/ICU version, policy versions and fixture digest. Preserve the controls in T `benchmark.dataset.ts`, `benchmark.runner.ts`, `benchmark.provenance.ts`, `benchmark.comparison.ts`. Do not add real-world cases to their denominator.

Create T `learning-cases.ts`, `learning.validators.ts`, `learning.runner.ts`, `learning.observation.ts`, `learning.scoring.ts` and `learning.report.ts`. Add `scripts/evaluate-learning.mts` following `scripts/evaluate-research.mts`. Register `eval:learning` as `node --import tsx scripts/evaluate-learning.mts` and include the script in formatting and test typechecking as appropriate. Keep all test logic in T. Accept `--case` repeatable, `--arm` repeatable, `--output` unique new file and `--baseline` read-only. Reject empty selections, unknown flags, mismatched dataset/metric versions or reused output. Default to offline development cases. No live or paid mode.

Separate input and rubric by construction. The runner accepts only the public scenario object and synthetic learner setup. Join labels with observations only after closing the application. Validate these records.

```text
CaseInput = {caseId, topic, aliases[], goal, mode, profileSetup[], documents[], budget, arm}
DocumentFixture = {fixtureId, url, title, description?, providerClass, version, ownerClass}
Rubric = {caseId, outcomes[{id, essential, acceptableEvidenceSets[[spanId]], level, role}], spans[]}
Span = {id, fixtureId, version, field, start, end, exactText}
Observation = {caseId, arm, requestKey, stageEvents[], runOutcomes[], disposition, usage}
StageEvent = {stage, outcomeKey?, documentKey?, questionKey?, claimKey?, atomKey?,
              rankBefore?, rankAfter?, result, reasonCode, reserved, used}
Disposition = no-opportunity | no-run | blocked | partial | ready | failed
```

Use bounded strict schemas, unique keys, and UTF-16 end-exclusive offsets compatible with JS slice. One acceptable evidence set can require several spans. The outer list represents alternatives. Never map rubric IDs into engine objects. Resolve span keys from the independent URL/version/offset inventory after execution. Store only synthetic identifiers and reason codes in reports.

## 2. Reproduce five counterexamples

Create `tests/unit/research-evaluation/learning-controls.test.ts`. Use public policy exports, adding explicit named exports if missing. Tests construct valid typed fixture data. Keep old observations in the frozen control. Assert corrected expectations on new policies as subsequent orders land.

- **Focus collision.** Topic `q`, aliases quark and quarks. Explicit mastery goal “Explain what quarks are and why they cannot be isolated.” Add the same topic to focus. At baseline the first intent becomes “Advance current focus: Understanding quarks”. Record any later recovery in the brief separately.
- **Capacity.** Feed `matchScore` and `qualifyMatches` five discovery-only titles “Understanding quarks” followed by mixing, spectroscopy, fits, masses or symmetries. Add “Basic particle physics” with description “Quarks are fundamental particles.” Supply full-text hits, source IDs and empty overlap lists, limit five. Baseline retains five leads. Remove only the leads and the introduction qualifies. Keep this policy probe separate from PostgreSQL ordering.
- **False readiness.** User `u`, topic `q` labeled “Understanding quarks”, aliases quark, flavor, color charge. Introductory preference, no mastery, exclusions or prerequisites. Goal “Explain what quarks are, why isolated quarks are not observed, and the experimental evidence for them.” Supply document `d` version 1, private, title “Flavor study”, description “The paper compares quark mixing matrices under a flavor symmetry.” Return it for all three deterministic questions. Call `buildBrief`, `extractPassages`, `extractClaims`, `buildEvidence`, `identifyGaps`, `makeGapReport`, `curateKnowledge`, `critiquePackage` with relevance targets. Fix clock at 2027-01-01T00:00:00.000Z, one synthesis score 1 and no unresolved claims. Expect zero question-linked gaps, a qualified package and no critic reasons at baseline. Replacing the text with “The paper compares transport matrices for a traffic forecast.” yields three question gaps and blocked. This does not exercise full handoff.
- **Effort coupling.** With 60 learner minutes and identical text, vary only light/standard/deep. Baseline produces introductory/intermediate/technical and 2/4/6 minutes.
- **Tie.** Add “Quarks are fundamental particles.” to the mixing sentence. Use six minutes and deep research. Run IDs `run-1` through `run-100` in both sentence orders. Observed control was 47 definition and 53 mixing for each order. Record the distribution. The robust baseline property is sensitivity to ID, not an exact distribution across runtimes. Keep statement identity constant.

Add independent non-pilot fixtures. Example goal “Explain why a queue can deliver the same message twice.” Good evidence “A queue may redeliver a message” is deliberately hedged and cannot be promoted by the current factual filter. Add an unhedged scoped control “In this queue, an expired acknowledgement deadline triggers another delivery of the same message.” A paper on queue throughput is topical only. Include a second-owner copy, a malformed offset, a negated relation and two duplicates. Use original synthetic notes and reserved `.invalid` URLs. Never use unverified real text as gold.

## 3. Exercise the real pipeline

Use `createTestDatabase`, `createRuntime`, `createServer` and `researchCall` as in T `benchmark.runner.ts`. Make an isolated database per case and arm. Use a rejecting PublicHttpClient and absent model by default. Supply strict URL-matched replay only for authorized fixtures. Stub gateway responses through the transport using `tests/integration/knowledge-opportunities/research-gateway.test.ts` patterns. Do not allow manual imports to forge gateway-only flags. Dispose both runtimes and schemas in finally blocks.

1. Register the topic, inspect context and submit `preferences.reviewed` at the observed version. Use actual assessment events for calibrated variants. Keep an unknown-profile version of the pilot.
2. Import seeds through `/knowledge/sources` and `/knowledge/imports`. Force approved replay via `/knowledge/research-gateway/search` only in augmentation arms. For personalized discovery POST `/knowledge/orchestration/run` with 60 minutes, 10 queries, model off, zero external after forced augmentation. Cold gateway uses Crossref and arXiv with allocation two. Legacy cold omits providers. Read qualified opportunities even if none exist.
3. POST `/research/cycles` with unique request ID, personalized, mastery, maxRuns 1, requested documents 25, iterations 8, tokens and cost zero, 60 minutes. Record actual allocation, normally 12/5 for deep. Read each investigation, evidence, synthesis, gaps, package and validated handoff as in `readRun`. No package means no handoff request. An empty cycle may report completed via an empty every-check. Score no-run explicitly.
4. Reconstruct selected evidence from persisted references and passage offsets. Add a bounded, disabled-by-default per-runtime observer only for missing pre-truncation data in K discovery, qualification and the R retrieval adapter. It receives opaque keys, score components, cutoffs and reasons. Inject a no-op by default, no global buffers, no IO in policy functions, no gold inputs. Unobservable losses stay unknown.

## 4. Attribute losses and run the matrix

For each required outcome, test whether any complete acceptable evidence set survives every stage in order. Record the first stage where no complete alternative survives. Distinguish absent corpus, pool cutoff, qualification, run choice, retrieval, segmentation, extraction, assessment, mapping, time, selection and handoff. Record explicit conflicts separately. Never count an unlinked snippet as evidence. Use a fixed-opportunity diagnostic and a separate replay of the same eligible bundles to isolate selection.

Use the exact arm keys `seed`, `seed-plus-leads`, `seed-plus-advanced`, `seed-plus-both`, `warm-default`, `cold-legacy` and `cold-gateway`. Vary insertion order, IDs and 6/15/60-minute budgets. With 02, cross K evidence filtering on/off with R filtering on/off in separate runtimes. Then isolate duplicate accounting, reservation and tie policy changes. Require identical fixture and request digests apart from named treatment fields. Private captures are absent from the checkout. If authorized copies are available, verify the benchmark §9 hashes and URL params. Otherwise label all arms synthetic and never claim an exact pilot replay.

Compute per-objective full essential recall, answerable essential recall, precision@5, first useful rank, evidence slot occupancy, distinct versions, exact citations, ready/useful counts, resource usage and p50/p95 by stage. Macro-average by objective. Empty denominators are undefined. Keep blocked and failed cases in full coverage. For Phase 01 unmapped educational criteria require independent labeling, never inferred success.

## Verification and handoff

```powershell
node --import tsx --test tests/unit/research-evaluation/learning-controls.test.ts tests/integration/research-evaluation/learning-runner.test.ts
node --import tsx scripts/evaluate-learning.mts --arm seed --arm seed-plus-both
```

Create the named integration test. Require zero real calls, repeatable normalized reports, failure on unmatched replay, no cross-owner leakage, explicit no-run and no changes to historical metrics. Run common gates. Hand over the frozen report location, manifest, earliest-loss table and data limitations. Rollback removes only the observer wiring and new runner entry point. Preserve reports.
