# Baymax

A personal, knowledge-first daily learning platform. Baymax will eventually curate research and articles, adapt to the learner's interests and knowledge, support exploration, and plan learning. This repository starts with **Phase 1: User Intelligence foundation and contracts**, not an AI chatbot.

## Run locally

Node.js 24+, npm 11. Clone the repository, then:

```sh
npm ci
npm run dev
```

Open http://localhost:5173 and paste the user token printed by the backend. The API listens on loopback port 3001, the UI uses a development proxy, and data is stored in SQLite. Stop both services with Ctrl+C. Optional environment variables: `BAYMAX_USER_TOKEN` (24+ chars, for persistent access across restarts), `BAYMAX_AGENT_TOKEN` (different, 24+ chars, enables restricted agent access), `BAYMAX_USER_ID` (default local-learner), `BAYMAX_DB_PATH` (default backend data/baymax.sqlite). Don't commit tokens or the database.

```sh
npm run check   # Turbo typecheck + tests + build
npm run test    # behavioural acceptance suite
```

## Layout

- `apps/backend` — Fastify REST API, SQLite transactional store, policy and context builder.
- `apps/frontend` — React/Vite local workspace to register topics, capture evidence, set explicit preferences and inspect history.
- `packages/contracts` — shared versioned Zod contracts and ContextBuilder interface.
- `docs/phase-1.md` — architecture, trust boundary, API, acceptance criteria and future phases.

This is a local development foundation, not an internet-facing authenticated multi-tenant service. Do not expose the API or Vite server publicly. There are no real personal datasets or AI keys in the repository.
