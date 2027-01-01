export const opportunitiesMigration = `
CREATE TABLE IF NOT EXISTS knowledge_opportunity_bank (
 user_id TEXT NOT NULL,id TEXT NOT NULL,status TEXT NOT NULL,updated_at TEXT NOT NULL,definition TEXT NOT NULL,
 PRIMARY KEY(user_id,id)
);
CREATE INDEX IF NOT EXISTS opportunity_status ON knowledge_opportunity_bank(user_id,status,updated_at);
`;
