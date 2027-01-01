# 07 | Determine whether a different query or source actually helps

[Implementation guide](README.md) · [Previous](06-learner-journey-and-recommendations.md) · [Next](08-semantic-advisor-experiments.md)

**Optional experiment.** Requires 01–06 and measured acquisition losses. Independent of 08. Read ADRs 0006–0008, 0010, 0013, 0020–0024, `docs/designs/research-gateway-phase-1.md` and benchmark §§3, 7 and 9. The offline experiment is implementable without outbound access. Live capture needs separate authorization and confirmed retention/evaluation rights. Never enable a new provider just to complete this order.

## 1. Select the bottleneck

Use 01's earliest-loss table on development cases. For each missing essential, determine whether the corpus lacks permitted supporting text, lack of retrieval hid existing text, or supported text was discarded. Only the first case belongs here. Split it into zero results, irrelevant results, wrong-level results, useful metadata without permission/text and missing source type. Record a predeclared hypothesis and candidate route. If nothing is missing at acquisition, publish that result and stop.

**Current path** — K `orchestration/personalized.handler.ts` uses the canonical topic label, A `knowledge-opportunities/providers/research-gateway/registry.service.ts` wraps the arXiv phrase and K `research-gateway/gateway.service.ts` reserves via P `research-gateway/ledger.repository.ts`. Direct owner search accepts exactly one query and a unique provider list. Tool records omit the query. Successful execution is a transport outcome. Crossref gateway metadata and web snippets remain discovery-only. An arXiv abstract is eligible only under existing provenance and scope checks.

## 2. Implement separate experiments

Add T `acquisition-cases.ts`, `acquisition.validators.ts`, `acquisition.runner.ts` and `acquisition.metrics.ts`. Reuse the 01 runner and `tests/integration/knowledge-opportunities/research-gateway.test.ts`. Extend the offline CLI with a validated `--experiment acquisition` option. Keep live execution in a separate explicit command following `scripts/evaluate-gateway.mts`. Never permit a replay miss to fall through to live.

| Experiment | Control | Treatment | Constant |
|---|---|---|---|
| Public wording | Literal topic label | Owner-approved, domain-disambiguated public phrase | Same provider, syntax, attempt count and limit |
| Query strategy | Two preselected broad public phrases | One foundation phrase plus one distinct gap phrase chosen from an approved finite list | Same two calls, same providers, same rights |
| Provider choice | Current allowed provider mix | Different approved allocation, only if available | Same approved public query, attempt count and result limit |
| Educational source ceiling | Actual cold or warm corpus | Add an original authorized introductory note to that corpus | Same downstream ranking, minutes and investigation allowance |
| Syntax | Existing phrase wrapper | New typed, provider-specific rendering after review | Same approved concepts, provider and capture window |

Use a fresh isolated schema for every arm. The educational-source ceiling measures what additional evidence could accomplish and must be reported separately from automatic source discovery. Include advanced goals where an introductory note should add little. Do not interpret an upper bound as a deployable provider result.

Use up to two provider executions per pilot-style case and at most ten retained candidates per execution. One POST with two providers consumes two attempts. Two different queries require two calls with one provider apiece. Never silently multiply a query-by-provider cross-product. Use the same mode per arm. To isolate wording, explicitly run gateway searches before local discovery in both arms, then set personalized external allowance to zero. Label this forced acquisition. Measure the normal local-first route separately.

Example synthetic experiment — literal label “Closing the AI verification loop” yields zero matching arXiv fixtures. A separately mapped public phrase “coding agent execution feedback” yields one permitted synthetic abstract on test-driven correction. A second approved held-out-check phrase yields only metadata. Expected counts are two attempts, one evidence-bearing response, one supported correction criterion and an unresolved independent-check criterion. The example illustrates expected processing only. It is not a live provider prediction or a production dictionary.

## 3. Authorize and replay correctly

Define two distinct schemas. The private capture manifest lives only in the approved fixture store. Report fields are an allowlist.

```text
Capture = {fixtureId, publicQueryId, provider, syntaxVersion, normalizedRequest,
           requestedLimit, captureAt, responseDigest, rightsVersion, permittedUses[],
           expiresAt?, fixtureLocation}
Outcome = {armId, caseId, publicQueryId, provider, executionStatus,
           attemptCount, reservedCount, returnedCount, retainedCount,
           newVersions, duplicateCount, leads, eligibleVersions,
           relevantAtLevel, newlySupportedCriteria, newlyDeliveredEssentials,
           elapsedMs, blockedReason?}
```

Use opaque publicQueryIds. Never include an arbitrary goal, alias, model phrase, raw query, secret, response or private location in the report. Only approved generic public wording is eligible for capture. Use exact owner-specified input through POST `/api/v1/knowledge/research-gateway/search` with `{query,providers,limit,consent:true}`. Read capabilities first. Respect enabled state, permitted uses, owner exclusions and account-side zero-overage controls. No live workflow for private pilot inputs. No change to scheduled behavior.

Replay by canonicalized request method, endpoint, decoded query parameter multiset, cursor, limits and syntax. Normalize equivalent URL encoding only. Preserve repeated parameters and actual phrase syntax. Verify digest, expiry and permitted use before reading the body. Reject duplicate ambiguous keys, unexpected URLs, unmapped requests and unused required fixtures. The six original pilot captures cannot stand in for changed queries. New queries require separately captured authorized responses or distinctly labeled synthetic responses.

The gateway currently generates a new execution ID per search. Do not assume repeated HTTP requests are idempotent. In the experiment use a durable attempt manifest keyed by run, arm, case and slot. Record intent before dispatch and the returned execution IDs after success. On interruption after intent, mark unknown and consume the slot. Reconcile with authorized execution history without resending. A duplicate start must not launch a second experiment. The provider ledger remains authoritative and is never reset to evade quotas. Use isolated offline replay for repetition. Respect capability minimum intervals and provider failure isolation. Never sleep in tests, use Effect Clock.

## 4. Promote only a proven change

Measure useful permitted evidence per attempted request, independent relevance@5, level fit, true duplicates, novel supported essentials, delivered coverage, visible omissions, marginal cost and latency by topic and profile. Count zero and failed calls in denominators. Record retained result counts separately from underlying API totals. Use 01 paired analysis and common gates. Require improved delivered coverage and useful evidence per equal allocation on locked cases, with no safety or beginner regression. A transport-only or lead-count gain does not pass. If there are too few observations, record inconclusive.

Prefer educational acquisition when new explanatory evidence produces the gain. Advance scholarly graph work only when unresolved identities, versions or related evidence are the limiting step. Full-text access needs a separate rights design. Production changes to canonical-label-only personalization require a new ADR and explicit reviewed consent. Preserve the current exact owner route. Keep any proposed external term plan separate from the private objective plan. Never expose an arbitrary URL or provider grammar from user text. Provider code remains in the A gateway adapter and uses the shared client.

## Verification and handoff

```powershell
node --import tsx --test tests/unit/research-evaluation/acquisition.test.ts tests/integration/knowledge-opportunities/research-gateway.test.ts tests/integration/research-evaluation/acquisition.test.ts
node --import tsx scripts/evaluate-learning.mts --experiment acquisition
```

Add the acquisition suites. Cover consent false, agent token, disabled provider, exhausted quota, interrupted reservation, concurrent attempts, changed query with old fixture, rich document refreshed by a lead, malicious snippet, expired rights, profile alias leakage and one failed provider beside a successful one. Assert zero real calls in all automated tests. Run common gates. Deliver an experiment matrix, authorized data manifest reference, outcome table and adopt/defer/reject decision per route. No production provider activation is part of this experiment. Rollback disables the new experimental route and preserves the ledger.
