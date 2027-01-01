# Baymax

A personal, knowledge-first daily learning platform. Baymax will eventually curate research and articles, adapt to the learner's interests and knowledge, support exploration, and plan learning. Implemented all seven User Intelligence Engine phases: foundation, explicit preferences, behavioural intelligence, knowledge, temporal context, exploration and consolidation. The local implementation uses deterministic evidence-backed policies, with an optional configurable model for preference interpretation.

## Run locally

Node.js 24+, npm 11. Clone the repository, then:

```sh
npm ci
npm run dev
```

Open http://localhost:5173 and paste the user token printed by the backend. The API listens on loopback port 3001, the UI uses a development proxy, and data is stored in PostgreSQL with pgvector. Stop both services with Ctrl+C. Optional environment variables: `BAYMAX_USER_TOKEN` (24+ chars, for persistent access across restarts), `BAYMAX_AGENT_TOKEN` (different, 24+ chars, enables restricted agent access), `BAYMAX_USER_ID` (default local-learner), `BAYMAX_DATABASE_URL` (default local Docker Compose database). Don't commit tokens or database credentials. See [database migration](docs/database-migration.md).

```sh
npm run check   # Turbo typecheck + tests + build
npm run test    # behavioural acceptance suite
npx playwright install chromium
npm run test:e2e # desktop and mobile browser journeys
```

## Layout

- `apps/backend` — Fastify REST API, PostgreSQL transactional store, policy and context builder.
- `apps/frontend` — React/Vite local workspace to register topics, capture evidence, set explicit preferences and inspect history.
- `packages/contracts` — shared versioned Zod contracts and ContextBuilder interface.
- `docs/phase-1.md` — architecture, trust boundary, API, acceptance criteria and future phases.

This is a local development foundation, not an internet-facing authenticated multi-tenant service. Do not expose the API or Vite server publicly. There are no real personal datasets or AI keys in the repository.

[Phase 2 architecture, model configuration, and API](docs/phase-2.md). The default natural-language interpreter runs locally with a bounded English grammar; an optional configurable model is available through the review screen. No live AI provider has been configured.

## User Intelligence roadmap

- [Phase 1](docs/phase-1.md)
- [Phase 2](docs/phase-2.md)
- [Phase 3](docs/phase-3.md)
- [Phase 4](docs/phase-4.md)
- [Phase 5](docs/phase-5.md)
- [Phase 6](docs/phase-6.md)
- [Phase 7](docs/phase-7.md)

The full seven-phase engine is local-first. External discovery/research feeds, production authentication, calibrated inference, real LLM/provider evaluation, and cloud deployment remain separate work. The API schedules consolidation while running; set BAYMAX_CONSOLIDATION_INTERVAL_MINUTES=0 to disable.

## Backend architecture

See [the Effect migration architecture](docs/backend-architecture.md) and [engineering rules](AGENTS.md). Run `npm run check`, `npm run smoke`, and `npm run test:e2e` before merging.

### Research Gateway (Phase 1)

See [the design and provider rights/limits](docs/designs/research-gateway-phase-1.md). Owner-authenticated `GET /api/v1/knowledge/research-gateway/capabilities` lists available providers; `POST /api/v1/knowledge/research-gateway/search` accepts `{ "query": "distributed systems", "providers": ["crossref", "arxiv"], "limit": 5, "consent": true }`. Results persist as private versioned corpus references. Read execution records via owner-authenticated `GET /api/v1/knowledge/research-gateway/executions`. Use `externalProviders` (and an explicit positive `maxExternalQueries`) on a personalized discovery run to permit bounded canonical-topic searches. No automatic external query from scheduled planning.

Optional web providers are disabled by default. For an account with confirmed provider-side zero paid overage and appropriate research/retention rights, configure `BAYMAX_BRAVE_SEARCH_KEY` or `BAYMAX_EXA_SEARCH_KEY`, the respective `BAYMAX_*_SEARCH_AUTHORIZED=true`, `BAYMAX_*_SEARCH_DAILY_LIMIT`, and `BAYMAX_*_SEARCH_MONTHLY_LIMIT`. For an approved SearXNG instance set `BAYMAX_SEARXNG_SEARCH_ENDPOINT`, `BAYMAX_SEARXNG_SEARCH_ENGINES`, `BAYMAX_SEARXNG_SEARCH_AUTHORIZED=true`, and both limits. Never set the authorization flag merely because an API key works. Brave standard terms do not permit this retention/evaluation workflow. Local quotas supplement, not replace, provider-side safeguards. Search metadata is not a source passage.

The manual `Live scholarly gateway smoke` workflow (or `node --import tsx scripts/evaluate-gateway.mts --live` with a disposable `BAYMAX_TEST_DATABASE_URL`) validates free public scholarly acquisition separately from deterministic tests. It reports actual results and transport failures; it does not measure educational relevance.
