export const learningSessionSchema = `
CREATE INDEX knowledge_objective_plan_version_lookup ON knowledge_objective_plans(user_id,plan_version);
CREATE TABLE learning_materials(
 user_id TEXT NOT NULL,id TEXT NOT NULL,revision TEXT NOT NULL,question_id TEXT NOT NULL,plan_version TEXT NOT NULL,definition JSONB NOT NULL,
 PRIMARY KEY(user_id,id,revision),FOREIGN KEY(user_id,question_id) REFERENCES assessment_questions(user_id,id)
);
CREATE INDEX learning_material_plan_lookup ON learning_materials(user_id,plan_version);
CREATE TABLE learning_sessions(
 user_id TEXT NOT NULL,id TEXT NOT NULL,run_id TEXT NOT NULL,material_id TEXT NOT NULL,material_revision TEXT NOT NULL,
 profile_version INTEGER NOT NULL,question_id TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL,definition JSONB NOT NULL,
 PRIMARY KEY(user_id,id),FOREIGN KEY(user_id,run_id) REFERENCES research_runs(user_id,id),
 FOREIGN KEY(user_id,material_id,material_revision) REFERENCES learning_materials(user_id,id,revision),
 FOREIGN KEY(user_id,profile_version) REFERENCES profile_versions(user_id,version),
 FOREIGN KEY(user_id,question_id) REFERENCES assessment_questions(user_id,id)
);
CREATE TABLE learning_session_events(
 user_id TEXT NOT NULL,id TEXT NOT NULL,session_id TEXT NOT NULL,kind TEXT NOT NULL,recorded_at TIMESTAMPTZ NOT NULL,
 assessment_event_id TEXT,definition JSONB NOT NULL,
 PRIMARY KEY(user_id,id),FOREIGN KEY(user_id,session_id) REFERENCES learning_sessions(user_id,id),
 FOREIGN KEY(user_id,assessment_event_id) REFERENCES evidence(user_id,id),
 CHECK ((kind='result')=(assessment_event_id IS NOT NULL))
);
CREATE UNIQUE INDEX learning_assessment_event_once ON learning_session_events(user_id,assessment_event_id) WHERE kind='result';
CREATE INDEX learning_session_event_order ON learning_session_events(user_id,session_id,recorded_at DESC,id);
CREATE INDEX learning_session_created_order ON learning_sessions(user_id,created_at DESC,id);
`;
