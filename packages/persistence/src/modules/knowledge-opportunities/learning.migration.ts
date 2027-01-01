export const learningMigration = `
CREATE TABLE IF NOT EXISTS knowledge_learning_plans (
  id TEXT NOT NULL,user_id TEXT NOT NULL,profile_version INTEGER NOT NULL,created_at TEXT NOT NULL,definition TEXT NOT NULL,
  PRIMARY KEY(user_id,id)
);
CREATE INDEX IF NOT EXISTS learning_plan_history ON knowledge_learning_plans(user_id,created_at);
CREATE TABLE IF NOT EXISTS knowledge_prerequisite (
  user_id TEXT NOT NULL,target_id TEXT NOT NULL,prerequisite_id TEXT NOT NULL,definition TEXT NOT NULL,
  PRIMARY KEY(user_id,target_id,prerequisite_id)
);
`;
