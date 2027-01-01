export const knowledgeMigration = `
CREATE TABLE IF NOT EXISTS knowledge_sources (
  id TEXT PRIMARY KEY, scope TEXT NOT NULL, definition TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS knowledge_subscriptions (
  user_id TEXT NOT NULL, source_id TEXT NOT NULL REFERENCES knowledge_sources(id),
  PRIMARY KEY(user_id, source_id)
);
CREATE TABLE IF NOT EXISTS knowledge_runs (
  id TEXT PRIMARY KEY, source_id TEXT NOT NULL REFERENCES knowledge_sources(id),
  user_id TEXT NOT NULL, status TEXT NOT NULL, started_at TEXT NOT NULL, definition TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS knowledge_one_running ON knowledge_runs(source_id) WHERE status='running';
CREATE INDEX IF NOT EXISTS knowledge_runs_user_source ON knowledge_runs(user_id,source_id,started_at);
CREATE TABLE IF NOT EXISTS knowledge_documents (
  id TEXT PRIMARY KEY, scope TEXT NOT NULL, canonical_url TEXT NOT NULL,
  version INTEGER NOT NULL, content_hash TEXT NOT NULL, discovered_at TEXT NOT NULL, definition TEXT NOT NULL,
  UNIQUE(scope,canonical_url)
);
CREATE INDEX IF NOT EXISTS knowledge_docs_scope_date ON knowledge_documents(scope,discovered_at);
CREATE TABLE IF NOT EXISTS knowledge_document_versions (
  document_id TEXT NOT NULL REFERENCES knowledge_documents(id), version INTEGER NOT NULL, definition TEXT NOT NULL,
  PRIMARY KEY(document_id,version)
);
CREATE TABLE IF NOT EXISTS knowledge_document_sources (
  document_id TEXT NOT NULL REFERENCES knowledge_documents(id),
  source_id TEXT NOT NULL REFERENCES knowledge_sources(id),
  PRIMARY KEY(document_id,source_id)
);
`;
