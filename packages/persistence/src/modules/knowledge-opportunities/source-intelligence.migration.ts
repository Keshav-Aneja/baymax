export const sourceIntelligenceMigration = `
CREATE TABLE IF NOT EXISTS knowledge_source_candidates (
 user_id TEXT NOT NULL,id TEXT NOT NULL,definition TEXT NOT NULL,PRIMARY KEY(user_id,id)
);
CREATE TABLE IF NOT EXISTS knowledge_source_evaluations (
 user_id TEXT NOT NULL,source_id TEXT NOT NULL,topic TEXT NOT NULL,evaluated_at TEXT NOT NULL,definition TEXT NOT NULL,
 PRIMARY KEY(user_id,source_id,topic,evaluated_at)
);
CREATE TABLE IF NOT EXISTS knowledge_source_monitoring (
 user_id TEXT NOT NULL,source_id TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('trial','active','paused')),
 PRIMARY KEY(user_id,source_id),FOREIGN KEY(user_id,source_id) REFERENCES knowledge_subscriptions(user_id,source_id)
);
`;
