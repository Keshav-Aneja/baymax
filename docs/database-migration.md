# Local PostgreSQL + pgvector

Run PostgreSQL 17 locally:

```sh
docker compose up -d postgres
npm ci
npm run dev
```

The development default is `postgresql://baymax:baymax-local-only@127.0.0.1:5432/baymax`. Override it with `BAYMAX_DATABASE_URL` for your environment. Use managed secrets and an appropriately scoped database account outside local development. Schema migrations are versioned and run under an advisory lock at startup.

## Move an existing SQLite database

1. Stop the existing Baymax backend and back up the SQLite database, including any WAL files or use SQLite's backup operation.
2. Set `BAYMAX_DATABASE_URL` to an **empty** PostgreSQL database. Do not point a running backend to it before the import.
3. Run:

```sh
npm run db:import -- /path/to/baymax.sqlite
```

The importer reads the existing Layer 2 database, checks every allowlisted table and refuses non-empty targets. It preserves IDs, versions, evidence order and source scope, rebuilding the full-text index in PostgreSQL. Data changes are atomic; the original database is opened read-only and never modified. Review table counts, then start the backend with the new URL. Keep the old backup until the new installation has been checked.

## Tests

Use a disposable database, never production:

```sh
export BAYMAX_TEST_DATABASE_URL=postgresql://baymax:baymax-local-only@127.0.0.1:5432/baymax
npm run check
npm run smoke
npm run test:e2e
```

Integration tests provision isolated schemas and use real PostgreSQL and pgvector. GitHub CI starts the pgvector PostgreSQL 17 service. Vector storage records the exact source document version, model identifier and dimensions; cosine search ignores unrelated models, incompatible dimensions, outdated versions and other users' private documents. The runtime does not invent embeddings when no model is configured.

No existing local user data is automatically copied or removed.
