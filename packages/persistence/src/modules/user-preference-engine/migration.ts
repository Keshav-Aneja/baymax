export const migration = `CREATE TABLE IF NOT EXISTS profile_versions (
  user_id TEXT NOT NULL, version INTEGER NOT NULL, snapshot TEXT NOT NULL, event_id TEXT,
  PRIMARY KEY(user_id,version)
);
CREATE TABLE IF NOT EXISTS topics(id TEXT PRIMARY KEY, definition TEXT NOT NULL, parent_id TEXT REFERENCES topics(id));
CREATE TABLE IF NOT EXISTS topic_names(name TEXT PRIMARY KEY, topic_id TEXT NOT NULL REFERENCES topics(id));
CREATE TABLE IF NOT EXISTS evidence(
  user_id TEXT NOT NULL,id TEXT NOT NULL,actor TEXT NOT NULL,fingerprint TEXT NOT NULL,event TEXT NOT NULL,
  recorded_at TEXT NOT NULL,outcome TEXT NOT NULL,profile_version INTEGER NOT NULL,
  PRIMARY KEY(user_id,id), FOREIGN KEY(user_id,profile_version) REFERENCES profile_versions(user_id,version)
);
CREATE INDEX IF NOT EXISTS evidence_user_recorded ON evidence(user_id,recorded_at,id);
CREATE INDEX IF NOT EXISTS evidence_user_type_recorded ON evidence(user_id,json_extract(event,'$.type'),recorded_at);
CREATE TABLE IF NOT EXISTS assessment_questions(user_id TEXT NOT NULL,id TEXT NOT NULL,definition TEXT NOT NULL,PRIMARY KEY(user_id,id));`;
