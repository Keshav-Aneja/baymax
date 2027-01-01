# Learning engine work order 07 — bounded acquisition experiments

**Offline synthetic experiment only.** No network, model, paid provider, new production search syntax or scheduled behavior was enabled. Evaluated code: [a57ffef](https://github.com/Keshav-Aneja/baymax/commit/a57ffefb2eadaba47588f41d78caeeb552c033b5), exact tree `43af4470511ea09dc91bd431fe027d37319fd6a3`. [Spec 07](../../Baymax-learning-engine-specs/07-authorized-source-experiments.md) · [ADR 0030](../adr/0030-offline-acquisition-experiments.md) · [Phase 06](learning-work-order-06-handoff.md).

## Bottleneck and hypotheses

The matched phase06 research matrix has 39 of 119 required outcome instances absent from permitted text (verification 15, inference 12, quarks 10, queues 2), nine retrieval losses and two selection losses; 69 technically delivered. Acquisition cannot fix the latter eleven without other changes.

The predeclared synthetic matrix contrasts three public-query strategies and a separate educational ceiling, using the original test-owned texts and explicitly labeled alternative arXiv abstract spans, at the same research/time allowance. The control may return empty, a lower-fit abstract, or metadata. The treatment may return an exact relevant foundation span. The independent gap query returns a relevant metadata lead only, not evidence. An advanced quark-symmetry goal is a negative control for introductory educational notes. This deliberately constructed counterfactual tests correctness and possible benefit; it is **not** an estimate of real search-provider performance.

## Implementation

- Separate CLI `--experiment acquisition` accepts no overrides to its paired cases or budgets. Each arm runs in a fresh disposable PostgreSQL schema, uses the existing owner-only gateway API and existing phase06-shadow pipeline, with zero personalized external-query allowance after forced acquisition. Maximum two attempts per case, ten retained candidates per execution, no query-provider Cartesian expansion. Provider caps and authoritative execution ledger are untouched.
- The private capture manifest pins synthetic rights, expiry, request method/endpoint, complete decoded parameter multiset, exact syntax and limit, and body SHA-256. Replays reject changed wording, expiry, tampering, ambiguous keys, unexpected URLs, and unused captures. Any other HTTP transport is rejected. Durable exclusive attempt intent is flushed before dispatch; unknown recovery is consumed, no resend, one terminal record. Capture/attempt records remain in the ignored local output directory.
- Outcomes use a strict allowlist: query ID, provider/status, actual attempted/reserved requests, bounded returned fixtures and retained documents, evidence/metadata counts, independent evidence-level relevance, exact supported criteria and technical delivered outcomes, latency. Metadata is never promoted to evidence. No raw query, response, corpus or credential is published.
- Existing provider phrase rendering is unchanged. A distinct typed-syntax comparison is deferred until the grammar and separate authorized captures are reviewed, rather than silently inventing permission for a real request.

## Matched results

26 arms / 13 pairs, including one specialist negative-control pair. [Machine-readable matched outcomes](learning-work-order-07-handoff-summary.json).

| Fixed experiment | Attempts per arm (aggregate) | Evidence-level relevant new versions, C → T | Relevant metadata leads, C → T | Technical gold findings delivered, C → T |
| --- | ---: | ---: | ---: | ---: |
| Literal vs domain-specific wording | 3 → 3 | 0 → 3 | 0 → 0 | 0/16 → 3/16 |
| Broad vs foundation + gap | 6 → 6 | 0 → 3 | 0 → 3 | 0/16 → 3/16 |
| Crossref vs arXiv allocation | 3 → 3 | 0 → 3 | 3 → 0 | 0/16 → 3/16 |
| Added educational notes (upper bound) | 0 → 0 | Not gateway-discovered | 0 → 0 | 0/17 → 3/17 |

All 24 gateway attempts across the three search experiments were reserved and executed against the rejecting replay; exact citation checks were 18/18 across all 26 arms. Relevant-at-level hits per attempt rose from 0 to 1 for wording/provider and from 0 to 0.5 for two-slot strategy. The corresponding technical outcomes improve by one per original topic; only one formally planned criterion is supported across each three-topic treatment (other objectives remain unparsed/incomplete). No new reviewed learner content is approved. No method addresses the missing second independent check just by collecting metadata. Advanced ceiling: 0/1 before and after introductory note. The gain is not additive across experiments: they deliberately reuse the same possible relevant evidence.

No real-world promotion is warranted. The hypothesis that a domain-disambiguated foundation query can supply missing explanatory text is promising **only under the controlled synthetic mapping**. Changing the provider mix can supply an abstract instead of metadata; two-slot strategy's second metadata lead is useful for discovery but does not close an essential criterion. Educational acquisition is a corroborating upper bound, not deployable automated retrieval. Introductory text does not answer a specialist relation.

## Safety and verification

Focused tests cover current gateway owner consent, agent denial, disabled provider, quota/reservation concurrency, cold local-first retrieval, rich-document refresh protection, absent corpus, exact replay, digest/rights/expiry, duplicate and interrupted attempts, one rate-limited/failed provider alongside a successful metadata response, malicious lead, and a private alias omitted from the replay. All 9 focused tests passed; full local suite passed 201 tests (79 unit,92 integration,30 browser), formatting, typed lint, architecture boundaries, typechecks, builds and compiled startup/restart/shutdown smoke. The unchanged 28 trial frozen shadow replay reproduces 69/119 technical outcomes, 61.07% macro, 23 technically ready, 113 charges, 116/116 citations; the Phase0 quality matrix remains 56/56 essential delivery, 63/63 citations, 58/58 retrieval recall, 60/60 questions, zero quality/safety violations. No model or provider requests left the replay. Hosted verification started on the exact code.

Keep production search unchanged. Run independently labeled held-out captures only with explicit user opt-in, confirmed retention rights, approved public phrases, and account-side caps. No user-private goals or real conversations may enter a provider request by default.
