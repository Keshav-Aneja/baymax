# ADR 0022 — OpenCode Go decision judge

- **Status:** Accepted
- **Date:** 2027-01-01

## Context

The owner confirmed OpenCode Go, not prepaid Console API credits. Standard Console calls fail with HTTP 402. OpenCode documents coding-agent traffic for Go chat models and separately permits decision models from any client.

## Decision

Supersede the provider-selection paragraph of ADR 0021, retaining its synthetic-only scope, deterministic gates, manual trusted-main workflow and credential handling. Use the shared AgentClient with a typed System One decision request; the shared HTTP service performs all provider requests. Pin Jev 1.16 and OpenCode Go's System One and allowance endpoints. For each fixture, ask atomic choice questions for gold finding satisfaction, delivered claim entailment and relevance. Validate exact question and criterion IDs, probability distributions and provider usage. Expose raw decisions and probability/confidence; label selected probabilities below 0.65 uncertain. Do not invent textual reasons. Version the rubric as 2; do not compare model-judge votes from different versions as if calibrated equally.

Before each model call check the Go rolling, weekly and monthly usage meters and refuse if near exhaustion (95%) or rate limited. Limit the full run to 20 requests and an estimated USD 0.025 of subscription allowance with bounded input. Require reported Go billing and zero incremental charge; stop on any provider error or nonzero charge. Use balance must be disabled by the account owner; no credits or provider fallback. No production research model or external web acquisition is enabled by this evaluation.

## Alternatives

- Switch DeepSeek chat to Go's coding endpoint: this is not typical coding-agent traffic and does not match the documented intended use.
- Purchase standard Console credits: unnecessary with the owner's existing Go subscription.
- Use model answers as a safety gate: independent deterministic checks remain authoritative.

## Consequences

The same encrypted GitHub secret works if entitled to Go. Deterministic CI uses mocked provider responses with real PostgreSQL evidence. Live evaluation remains separately opt-in, reproducible in inputs but advisory and not a proof of real-world truth.

References: [OpenCode Go](https://opencode.ai/docs/console/go/), [System One Choice](https://docs.typesafe.ai/primitives/choice).
