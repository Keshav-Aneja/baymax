export const corpusSchema = `
CREATE TABLE knowledge_sources (
  id TEXT PRIMARY KEY, scope TEXT NOT NULL, definition JSONB NOT NULL
);
CREATE TABLE knowledge_subscriptions (
  user_id TEXT NOT NULL, source_id TEXT NOT NULL REFERENCES knowledge_sources(id),
  PRIMARY KEY(user_id, source_id)
);
CREATE TABLE knowledge_runs (
  id TEXT PRIMARY KEY, source_id TEXT NOT NULL REFERENCES knowledge_sources(id),
  user_id TEXT NOT NULL, status TEXT NOT NULL, started_at TEXT NOT NULL, definition JSONB NOT NULL
);
CREATE UNIQUE INDEX knowledge_one_running ON knowledge_runs(source_id) WHERE status='running';
CREATE INDEX knowledge_runs_user_source ON knowledge_runs(user_id,source_id,started_at);
CREATE TABLE knowledge_documents (
  id TEXT PRIMARY KEY, scope TEXT NOT NULL, canonical_url TEXT NOT NULL,
  version INTEGER NOT NULL, content_hash TEXT NOT NULL, discovered_at TEXT NOT NULL, definition JSONB NOT NULL,
  search_document TSVECTOR GENERATED ALWAYS AS (
    to_tsvector('simple', coalesce(definition#>>'{content,title}','') || ' ' ||
      coalesce(definition#>>'{content,description}','') || ' ' ||
      coalesce(definition#>>'{content,authors}',''))
  ) STORED,
  UNIQUE(scope,canonical_url)
);
CREATE INDEX knowledge_docs_scope_date ON knowledge_documents(scope,discovered_at);
CREATE INDEX knowledge_docs_search ON knowledge_documents USING gin(search_document);
CREATE TABLE knowledge_document_versions (
  document_id TEXT NOT NULL REFERENCES knowledge_documents(id), version INTEGER NOT NULL, definition JSONB NOT NULL,
  PRIMARY KEY(document_id,version)
);
CREATE TABLE knowledge_document_sources (
  document_id TEXT NOT NULL REFERENCES knowledge_documents(id),
  source_id TEXT NOT NULL REFERENCES knowledge_sources(id),
  PRIMARY KEY(document_id,source_id)
);
CREATE TABLE knowledge_identity (
  scope TEXT NOT NULL, identity TEXT NOT NULL, document_id TEXT NOT NULL REFERENCES knowledge_documents(id),
  PRIMARY KEY(scope,identity)
);
CREATE TABLE knowledge_source_candidates (
  user_id TEXT NOT NULL,id TEXT NOT NULL,definition JSONB NOT NULL,PRIMARY KEY(user_id,id)
);
CREATE TABLE knowledge_source_evaluations (
  user_id TEXT NOT NULL,source_id TEXT NOT NULL,topic TEXT NOT NULL,evaluated_at TEXT NOT NULL,definition JSONB NOT NULL,
  PRIMARY KEY(user_id,source_id,topic,evaluated_at)
);
CREATE TABLE knowledge_source_monitoring (
  user_id TEXT NOT NULL,source_id TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('trial','active','paused')),
  PRIMARY KEY(user_id,source_id),FOREIGN KEY(user_id,source_id) REFERENCES knowledge_subscriptions(user_id,source_id)
);
CREATE TABLE knowledge_learning_plans (
  id TEXT NOT NULL,user_id TEXT NOT NULL,profile_version INTEGER NOT NULL,created_at TEXT NOT NULL,definition JSONB NOT NULL,
  PRIMARY KEY(user_id,id)
);
CREATE INDEX learning_plan_history ON knowledge_learning_plans(user_id,created_at);
CREATE TABLE knowledge_prerequisite (
  user_id TEXT NOT NULL,target_id TEXT NOT NULL,prerequisite_id TEXT NOT NULL,definition JSONB NOT NULL,
  PRIMARY KEY(user_id,target_id,prerequisite_id)
);
CREATE TABLE knowledge_hypotheses (
  user_id TEXT NOT NULL,id TEXT NOT NULL,edition_date TEXT NOT NULL,created_at TEXT NOT NULL,definition JSONB NOT NULL,
  PRIMARY KEY(user_id,id)
);
CREATE INDEX knowledge_hypotheses_user_date ON knowledge_hypotheses(user_id,edition_date);
CREATE TABLE knowledge_opportunity_bank (
  user_id TEXT NOT NULL,id TEXT NOT NULL,status TEXT NOT NULL,updated_at TEXT NOT NULL,definition JSONB NOT NULL,
  PRIMARY KEY(user_id,id)
);
CREATE INDEX opportunity_status ON knowledge_opportunity_bank(user_id,status,updated_at);
CREATE TABLE knowledge_discovery_runs (
  user_id TEXT NOT NULL,id TEXT NOT NULL,mode TEXT NOT NULL,status TEXT NOT NULL,started_at TEXT NOT NULL,definition JSONB NOT NULL,
  PRIMARY KEY(user_id,id)
);
CREATE UNIQUE INDEX one_discovery_run ON knowledge_discovery_runs(user_id,mode) WHERE status='running';
CREATE TABLE knowledge_opportunity_feedback (
  user_id TEXT NOT NULL,opportunity_id TEXT NOT NULL,definition JSONB NOT NULL,PRIMARY KEY(user_id,opportunity_id),
  FOREIGN KEY(user_id,opportunity_id) REFERENCES knowledge_opportunity_bank(user_id,id)
);
`;
