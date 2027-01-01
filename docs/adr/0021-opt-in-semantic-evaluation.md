# ADR 0021 — Opt-in semantic research evaluation

- **Status:** Accepted; provider choice superseded by ADR 0022
- **Date:** 2027-01-01

## Context

ADR 0020 establishes an offline baseline and exact-phrase coverage. An independent semantic judge can detect paraphrased findings, unsupported implications, contradictions and relevance errors that exact lexical checks miss.

## Decision

Keep the deterministic pipeline unchanged. The evaluation command opts in with `--semantic` and sends only the purpose-written fixture rubric, authorized synthetic source text and mechanically verified delivered claims/evidence to a separate model judge. The judge is not part of Baymax production research and does not determine safety gate success. Do not send any observation with deterministic safety violations. Exclude other-owner and forbidden sources and quarantine findings from the judge's prompt. The judge sees the gold rubric only after the pipeline has finished. Validate one judgment for every expected finding and delivered claim; reject missing, duplicate or unknown IDs, malformed output, or missing provider usage. Never treat uncertain judgments as passing.

Use the shared AgentClient and HTTP client with an explicit DeepSeek Chat Completions wire profile (bounded max_tokens and non-thinking mode). Pin the user-supplied standard OpenCode Console endpoint and the paid DeepSeek Flash model; use an externally provisioned API key only for that endpoint, no redirects or fallbacks. Reserve a worst-case estimate from bounded request bytes and maximum output at published undiscounted uncached rates. Stop on provider errors or budget exhaustion, limit to 20 requests, no retries, maximum estimated spend USD 0.15 per run; actual costs depend on current provider pricing. Record model, rubric, reservations, measured tokens, and actual OpenCode-reported charges and billing source separately. The standard Console endpoint may spend existing prepaid balance; never purchase credits or use the coding-only Go endpoint for this workload. Never print secrets, commit credentials or execute on pull requests. The workflow is manual, limited to the trusted default branch, with the credential available only to the evaluation step; no web tools, external acquisition or production data.

## Alternatives

- Use the research agent as its own grader: risks correlated biases and leaks the gold rubric into generation.
- Replace deterministic tests with model judgments: non-reproducible and inappropriate for authorization, provenance and budget gates.
- Invoke a coding subscription with an unrelated workload: do not bypass provider restrictions.

## Consequences

The standard test suite remains credential-free. Model judgment is advisory and needs human calibration, including verification against deliberately missed or contradicted synthetic cases. Comparisons must preserve dataset and rubric version. This mode measures semantic evaluation of the deterministic research pipeline, not model-assisted research execution or live-source truth.
