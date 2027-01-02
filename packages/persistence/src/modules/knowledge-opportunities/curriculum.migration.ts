export const curriculumSchema = `
CREATE TABLE learning_curriculum_drafts (
  user_id TEXT NOT NULL, id TEXT NOT NULL, curriculum_id TEXT NOT NULL,
  profile_version INTEGER NOT NULL, expected_revision INTEGER NOT NULL,
  definition JSONB NOT NULL,
  PRIMARY KEY(user_id,id),
  FOREIGN KEY(user_id,profile_version) REFERENCES profile_versions(user_id,version)
);
CREATE TABLE learning_curriculum_revisions (
  user_id TEXT NOT NULL, curriculum_id TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision>0),
  draft_id TEXT NOT NULL, learning_plan_id TEXT NOT NULL,
  intent_id TEXT NOT NULL, objective_version TEXT NOT NULL,
  definition JSONB NOT NULL,
  PRIMARY KEY(user_id,curriculum_id,revision),
  UNIQUE(user_id,draft_id),
  FOREIGN KEY(user_id,draft_id) REFERENCES learning_curriculum_drafts(user_id,id),
  FOREIGN KEY(user_id,learning_plan_id) REFERENCES knowledge_learning_plans(user_id,id),
  FOREIGN KEY(user_id,intent_id,objective_version) REFERENCES knowledge_objective_plans(user_id,intent_id,plan_version)
);
CREATE TABLE learning_curricula (
  user_id TEXT NOT NULL,curriculum_id TEXT NOT NULL,current_revision INTEGER NOT NULL,
  PRIMARY KEY(user_id,curriculum_id),
  FOREIGN KEY(user_id,curriculum_id,current_revision) REFERENCES learning_curriculum_revisions(user_id,curriculum_id,revision)
);
CREATE TABLE learning_curriculum_day_bindings (
  user_id TEXT NOT NULL, curriculum_id TEXT NOT NULL, revision INTEGER NOT NULL,
  ordinal INTEGER NOT NULL CHECK(ordinal>0), learning_plan_id TEXT NOT NULL,
  intent_id TEXT NOT NULL, objective_version TEXT NOT NULL, definition JSONB NOT NULL,
  PRIMARY KEY(user_id,curriculum_id,revision,ordinal),
  FOREIGN KEY(user_id,curriculum_id,revision) REFERENCES learning_curriculum_revisions(user_id,curriculum_id,revision),
  FOREIGN KEY(user_id,learning_plan_id) REFERENCES knowledge_learning_plans(user_id,id),
  FOREIGN KEY(user_id,intent_id,objective_version) REFERENCES knowledge_objective_plans(user_id,intent_id,plan_version)
);
CREATE TABLE learning_curriculum_confirmations (
  user_id TEXT NOT NULL, idempotency_key TEXT NOT NULL,
  curriculum_id TEXT NOT NULL, revision INTEGER NOT NULL,
  request JSONB NOT NULL,
  PRIMARY KEY(user_id,idempotency_key),
  FOREIGN KEY(user_id,curriculum_id,revision) REFERENCES learning_curriculum_revisions(user_id,curriculum_id,revision)
);
`;
