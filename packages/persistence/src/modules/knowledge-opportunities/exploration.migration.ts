export const explorationMigration = `
CREATE TABLE IF NOT EXISTS knowledge_hypotheses (
 user_id TEXT NOT NULL,id TEXT NOT NULL,edition_date TEXT NOT NULL,created_at TEXT NOT NULL,definition TEXT NOT NULL,
 PRIMARY KEY(user_id,id)
);
CREATE INDEX IF NOT EXISTS knowledge_hypotheses_user_date ON knowledge_hypotheses(user_id,edition_date);
`;
