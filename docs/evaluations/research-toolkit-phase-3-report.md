# Research Toolkit Phase 3 — Full-text evidence acquisition

[Design](../designs/research-toolkit-phase-3.md) · [ADR 0033](../adr/0033-authorized-fulltext-and-version-provenance.md)

## What changed

The Phase 2 gateway could identify paper and OA links but not teach from discovery-only metadata. Phase 3 adds an owner-consented acquisition boundary: explicit exact URL, authorized private use, current private lead and no publication warning. It reads bounded HTTPS bytes through DNS-pinned HTTP, extracts plain text in bounded workers, rejects paywall/verification interstitials and unsupported media, quarantines prompt-injection-like text, and binds the accepted projection to immutable source versions and exact source block offsets (with PDF page when available). It never downloads from an OA candidate automatically or promotes captions/tables into prose evidence. Current version and exact source locator checks govern research passage use. Existing sources and semantics of pre-existing metadata evidence remain unchanged.

Readability and PDF.js are implemented and tested against original synthetic HTML/PDF. Trafilatura and sandbox-enabled, offline Playwright rendering passed locally on the same authorized synthetic prose. Optional Docling adapter is implemented for a separately provisioned offline environment with local model artifacts but was not exercised with Docling weights; GROBID remains optional and deferred. The 8k evidence projection is explicitly bounded and safe extracted prose beyond it (up to 60k total) is retained for later targeted retrieval; no OCR, table reconstruction or visual interpretation is inferred.

## Matched three-topic experiment

Actual HTTP API, Effect service, separate parser workers, PostgreSQL corpus, opportunity discovery, research retrieval, claim/evidence and shadow handoff were exercised with original synthetic fixture HTTP responses. Each pair starts with the same private metadata lead, same learner goal, 60 minutes, one run, 25-document/8-iteration research budget, zero model calls. The treatment differs only by one permitted full-text document read. Each scenario predeclares three essential source sentences. Exact delivery requires a selected handoff passage with matching text, document version 2 and the corresponding original source locator. This is deliberately a missing-source-text experiment, not live provider recall or actual user learning retention.

| Topic | Metadata only | With full-text extraction | Additional document reads |
| --- | ---: | ---: | ---: |
| Closing the AI verification loop | 0/3 | 2/3 | 1 |
| LLM inference engineering | 0/3 | 3/3 | 1 |
| Quarks | 0/3 | 3/3 | 1 |
| **Total** | **0/9** | **8/9** | **3** |

All three representative essential findings are delivered with extraction locators. The missed verification finding remains explicitly undelivered; the experiment measures actual selection, not merely fetched text. One new charged source version per topic. No actual external provider calls or new user data were sent. These fixture gains justify further testing but cannot be added arithmetically to the 28-case baseline or claimed as real learning gains.

## Independent semantic evaluation

`npm run eval:fulltext -- --semantic` runs the same original synthetic pairs then sends only blinded candidate claims/citations, a predefined objective and reference findings to the existing bounded OpenCode Go decision evaluator. Cases alternate the A/B arm ordering; the judge does not see which arm acquired text. It independently evaluates essential coverage, citation entailment, objective relevance and clarity, with uncertain outcomes retained. The rubric is separated from the research pipeline. Invalid/invented verdicts fail closed, each call preflights the Go allowance and no paid fallback is permitted. Mock transport verifies the protocol, not semantic merit. Actual live judge results are **not yet measured**: the manually dispatched workflow retains the established main-only secret guard and offers `scope=fulltext` after authorized promotion. No claim of live semantic improvement is warranted.


## Regression and engineering checks

- 91 unit, 105 integration and 30 desktop/mobile browser tests passed (226 total). Disposable PostgreSQL/pgvector used; compiled backend startup, scheduler, shutdown and restart passed, and the bundled HTML/PDF worker was tested directly. Architecture boundary check (455 modules), formatting and lint passed; final exact strict type/build checks run separately.
- Phase 0, 20 frozen cases: 56/56 essential extraction and delivery, 63/63 exact citations, 58/58 recall, 60/60 question retrieval, 60/62 retrieval precision, no quality/safety violations or outbound/model requests. Matched baseline unchanged.
- Production dependency audit: one existing high Zod 3 advisory ([GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5)); remediation requires a major dependency migration. The new parser dependencies were not individually flagged. This is an explicit remaining security gate for the optimization/adversarial testing phase, not a clean audit claim. All added network/worker payloads have strict byte and structure caps.
- The 28 frozen shadow learning cases match every Phase 2 case on disposition, exact outcome paths, coverage, answerable coverage, precision-at-5, citations and durable investigated versions: 69/119 essential outcomes, 61.07% macro, 23 technically ready, five no-opportunity, 116/116 citations, 113 charged versions. As expected, the default-disabled acquisition capability does not change the old source corpus. The paired full-text CLI independently reproduces the 0/9 → 8/9 intervention. [Machine-readable summary](research-toolkit-phase-3-summary.json).
- Nine archived Crossref/arXiv response arms reproduce Phase 2's qualifying opportunity counts, technical readiness, claim statements/provenance and question counts exactly. Legacy cold 0/3 ready; gateway cold 2/3; augmented 3/3. These replayed sources are unchanged and do not constitute a live full-text acquisition benchmark.
- Final exact strict TypeScript package/test checks, final lint and formatting and both compiled parser entry points passed. Optional parser smoke passed for Trafilatura and sandboxed offline Playwright. No external inference requests were made.

**Decision:** publish default-disabled candidate. The controlled end-to-end extraction improvement is measurable, with the remaining one missing essential still visible. Real provider/source acquisition under confirmed rights, an independently judged semantic run, and actual reviewed lesson/retention outcomes remain required before a production rollout. Proceed to Phase 4 engineering/emerging knowledge intelligence while preserving the verified baseline.
