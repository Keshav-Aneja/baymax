# ADR 0006: Central external HTTP service and reusable agent client

**Status:** Accepted

**Date:** 2027-01-01

## Context
The preference interpreter directly performed provider HTTP calls, including request construction, model configuration, response parsing and feature-specific prompt text. As more agents and integrations are introduced, duplicated provider plumbing would complicate error handling, security and testing.

## Decision
- All server-side outbound HTTP goes through the reusable Effect `HttpClient` service in `packages/clients/src/http/`. Each concrete external integration owns its own thin typed client/service, request mapping and response validation. Feature use cases and controllers must not call fetch or vendor SDKs directly.
- All structured model/agent calls use the single `AgentClient` service in `packages/clients/src/agent/`. Accept messages and caller-owned response schema; return a typed Effect. Keep provider configuration, HTTP body construction, authentication/headers, protocol mapping and response parsing in this client. New provider protocols can be implemented behind this boundary without rewriting engine logic.
- The engine owns the preference-interpreter port. The backend adapter supplies the preference extraction prompt and schema, invoking AgentClient via dependency injection from the composition root. No engine core dependency on a concrete provider, network client or infrastructure package.
- Keep timeouts, interruption, no automatic redirects and typed failures at the shared network boundary. Allow HTTPS and loopback HTTP for local models; never log credentials, request payloads or raw provider error bodies. Do not silently retry cost-bearing or non-idempotent requests. No live AI provider is configured or contacted by default.
- Browser same-origin API requests are isolated in the feature API service and checked against response validators.

## Alternatives
Separate ad hoc model fetch clients per feature create inconsistent security/error behavior. A universal agent framework or vendor switch is unnecessary for this existing OpenAI-compatible structured-output protocol. A provider-specific type leaked into the core couples future engines to one integration.

## Consequences
Feature logic retains ownership of prompts and schema; infrastructure owns transport and protocol. This is a reusable client, not a new agent framework. Unit tests verify multiple response schema types, error handling and reuse; integration tests exercise the actual local HTTP service and mocked provider through the application's API. No real model accuracy claim is made.
