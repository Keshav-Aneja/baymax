# ADR 0041 — Private session briefs guide authorized research

- **Status** — Proposed for the local curriculum candidate.
- **Date** — 2027-01-02

## Context

Broad topic search can yield a relevant bibliography without answering the questions on which the next lesson depends. Curriculum revision and source access can also change between planning and serving.

## Proposed decision

Derive private research briefs from the next confirmed session objectives. Prefer existing authorized and current evidence. Separate public query approval, provider dispatch, exact document authorization, and readiness for reviewed teaching. Return criterion-scoped support or explain the reason an essential gap remains. Reuse the existing routing, budget, provenance and access controls.

The local implementation candidate adds a narrow alternative for an exact, owner-authorized GitHub documentation fragment when public-document transport is unavailable. It uses fixed public GitHub REST endpoints and the shared client and GitHub provider ledger, never credentials, redirects, remote code, or dynamic paths from search results. The owner supplies the public repository, full commit SHA, text-doc path, whole-line range and rights attestation. Verify public repository identity, permissive license at the exact ref, the requested file location and exact Git blob digest; reject conflicting file-specific SPDX metadata. Preserve only a bounded private fragment with the pinned source, license and line locator. This route is default-disabled, requires separate operator configuration and explicit consent, does not fetch automatically, and does not establish claim support. No raw-provider payloads are published or persisted.

## Alternatives

Researching every milestone at confirmation spends resources on distant sessions whose scope or references may change. Reusing sources by topic without a criterion binding makes coverage and failures difficult to interpret.

## Consequences

Research becomes measurable against a bounded promise and can prepare a few sessions at a time. Disable the candidate to stop creating new curriculum briefs and preserve existing evidence and approvals under their versioned scopes. This proposal builds on ADRs 0027, 0033, 0035 and 0036.

[Implementation design](../designs/learning-curriculum/04-session-research.md)

The raw-document option is a separately approved transport, not an automated fallback after a failed Contents run. It uses the fixed official `raw.githubusercontent.com` host, with an owner-selected full commit, file path, line range and expected Apache-2.0, MIT or strictly matched BSD-3-Clause license; no arbitrary network targets, credentials, redirects, or provider-generated follow-up URLs. Fetch the pinned root LICENSE and exact text separately under the existing shared GitHub ledger. Documentary Python text paths under tutorial/documentation directories may also be selected as inert source text, never executed. Validate the standard grant and conflicting file metadata, compute both SHA-256 byte digests and the source blob SHA, and persist only the selected private fragment, exact line locator and digest metadata. A shared first-request key prevents reuse across the two transport routes. Raw remains independently default-disabled. This is an exact document path, not broad web discovery or a way to repeat an access-limited request.
