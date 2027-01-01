export const orchestrationMigration = `
CREATE TABLE IF NOT EXISTS knowledge_discovery_runs (
 user_id TEXT NOT NULL,id TEXT NOT NULL,mode TEXT NOT NULL,status TEXT NOT NULL,started_at TEXT NOT NULL,definition TEXT NOT NULL,
 PRIMARY KEY(user_id,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_discovery_run ON knowledge_discovery_runs(user_id,mode) WHERE status='running';
CREATE TABLE IF NOT EXISTS knowledge_opportunity_feedback (
 user_id TEXT NOT NULL,opportunity_id TEXT NOT NULL,definition TEXT NOT NULL,PRIMARY KEY(user_id,opportunity_id),
 FOREIGN KEY(user_id,opportunity_id) REFERENCES knowledge_opportunity_bank(user_id,id)
);
`;
