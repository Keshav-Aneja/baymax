# ADR 0030 — Isolate source acquisition experiments from production scheduling

- **Status:** Accepted for offline synthetic experiments only; no provider rollout.
- **Date:** 2027-01-02

## Context

Matched research delivery after work order 06 leaves 39/119 outcome instances absent from the permitted local corpus. Nine retrieval losses and two selection losses have evidence present and must not be credited to acquisition.

## Decision

- Use a separate strictly parameterized `--experiment acquisition` evaluation path, with isolated PostgreSQL schemas, original synthetic source fixtures, public query IDs from a finite list, explicit owner gateway requests, fixed budgets and the phase06-shadow research path. Default benchmark and production query paths remain unchanged.
- Keep public query intent and provider attempt identities separate from private learner aliases/objectives. Each requested provider consumes one measured slot; no query-provider cross-product. All forced acquisition arms disable personalized external allowance afterward. Empty, deferred and failed requests remain in denominators.
- Capture manifests specify exact method, endpoint, decoded repeated query multiset, syntax version, requested limit, original synthetic rights, expiry and SHA-256 body digest. The rejecting replay uses no external transport or configured model. It rejects unexpected requests, mismatched query syntax, expired/unapproved rights, body tampering and unused or ambiguous fixtures.
- Private append-only attempt records create exclusive durable intent before dispatch, then a single terminal record with the authoritative returned execution ID. A duplicate slot or unknown recovery never dispatches again. No live experiment is authorized by this record; a future explicit live command would need reconciliation, verified permitted uses, account limits and separate consent.
- Evaluate literal versus domain-disambiguated wording, two-slot foundation/gap strategy, allowed provider allocation and educational evidence ceiling separately at matched budgets. Keep the existing literal provider rendering; a distinct typed syntax treatment requires reviewed grammar and separate approved captures. Metadata-only leads cannot establish evidence. Trial results, relevance labels and scoring are synthetic and cannot establish real provider efficacy or human learning gain.
- Public report allowlist contains opaque query IDs, exact denominators, provider/status, bounded counts, coverage and latency. No raw response, private query, credential or manifest location. A source-based gain must manifest as delivered exact evidence, not just successful transport or more leads.

## Consequences

No new live provider, paid call, scheduled behavior, automatic query rewriting or user-data exposure. Keep production disabled pending independent locked-case evidence and explicit authorization. Preserve the gateway ledger; a replay miss is a test failure, never live fallback.
