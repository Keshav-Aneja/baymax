# Phase 3 — Full-text acquisition and document intelligence

See [ADR 0033](../adr/0033-authorized-fulltext-and-version-provenance.md).

```mermaid
flowchart LR
    L[Private metadata lead] --> R[Owner exact URL and rights consent]
    R --> V[Current source and publication eligibility]
    V --> Q[Atomic acquisition reservation]
    Q --> B[DNS-pinned bounded HTTPS bytes]
    B --> P[Isolated HTML or PDF parser]
    P --> T[Quality and quarantine]
    T --> X[Immutable extraction artifact]
    T --> D[Versioned 8k evidence projection]
    X --> D
    D --> E[Exact passage and source locator]
    E --> C[Existing evidence assessment and research handoff]
```

## API

All routes are under `/api/v1/knowledge/acquisition`.

- `GET /capabilities`: configured quota and parsers; capability listing is not an assertion that optional runtime dependencies are healthy.
- `POST /execute`: owner token; body `{documentId,documentVersion,url,format:"html"|"pdf",parser?,permission:{basis:"owner-authorized-private-use",attested:true},consent:true}`. Only retrieve a current private metadata lead at its exact canonical source URL or a previously observed matching OA candidate URL. The owner must have documented rights to retrieve/retain it; do not use URLs requiring sign-in or restricted use. No automatic retries or redirects. Output reports acquired/unchanged/deferred/failed, quality, ledger reason and artifact if accepted.
- `GET /artifacts/:id/:version`: owner-only immutable extraction and source locator record. No raw HTML/bytes. Safe normalized prose blocks are retained up to 60k chars, with the projected evidence text limited to 8k. Table/figure text is structural metadata only, not claim support.

## Default-off configuration

| Environment | Purpose |
|---|---|
| BAYMAX_ACQUISITION_AUTHORIZED | Explicit permitted public-HTTPS acquisition and private-use rights policy attestation |
| BAYMAX_ACQUISITION_DAILY_LIMIT / MONTHLY_LIMIT | Positive local caps, maxima 20/200 |
| BAYMAX_ACQUISITION_LOCAL_PARSERS_AUTHORIZED | Operator attests local, network-isolated Python environment; default false |
| BAYMAX_ACQUISITION_PYTHON | Absolute path to pre-provisioned isolated Python executable (Trafilatura) |
| BAYMAX_ACQUISITION_DOCLING_ARTIFACTS | Optional local Docling artifacts directory and installed local package; no downloads |
| BAYMAX_ACQUISITION_RENDER_AUTHORIZED | Operator attests isolated, sandbox-enabled browser runtime; default false |
| BAYMAX_ACQUISITION_BROWSER_EXECUTABLE | Explicit absolute path to sandbox-capable Chromium |

The pinned optional Trafilatura environment is documented in `apps/backend/src/modules/knowledge-opportunities/providers/acquisition/requirements/trafilatura.txt`. Use a separate venv, and supply a network-isolated deployment environment. Docling optional parser expects pre-provisioned model artifacts; no remote services, OCR or model downloads. Optional GROBID is deferred. Browser receives authorized captured bytes only; offline routes deny traffic, sandbox must remain enabled. Never disable Chromium's sandbox to make rendering work.

## Evidence contract

Each acquired `Document` version embeds an extraction source URL, parser, SHA-256 of received bytes and exact spans. Each `EvidencePassage` originating from the projection includes a locator with body digest, source URL, parser, normalized block ordinal, original block offsets and PDF page if known. Unsupported graphic/table interpretations remain outside the evidence corpus. An 8k projection is not the entire document; `truncated` and explicit limitations remain inspectable, and safe capped retained blocks can be used by future bounded retrieval algorithms.

## Evaluation

`npm run eval:fulltext` on disposable pgvector PostgreSQL compares identical synthetic metadata leads against HTML/PDF retrieval using the actual research pipeline. The paired arms share learner goal and research budget, differ by one authorized document read, and check exact essential evidence against the original source locator. Existing Phase 0 and 28-case shadow regression remain frozen. Optional local parser smoke: `npm run test:optional-parsers` with `BAYMAX_TEST_PARSER_PYTHON` and/or `BAYMAX_TEST_RENDER_BROWSER` pointing at provisioned local tools; optional `BAYMAX_TEST_DOCLING_ARTIFACTS`.

`npm run eval:fulltext -- --semantic` is explicitly gated by the existing OpenCode Go allowance preflight; paired synthetic arms are blinded and independent coverage, entailment, relevance and clarity judgments are preserved. The main-only workflow `Semantic research evaluation` has a manual `scope=fulltext` option. No model request is necessary for local deterministic checks. Do not confuse mock or deterministic results with actual semantic evaluation.
