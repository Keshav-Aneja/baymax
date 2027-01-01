export const objectivesSchema = `
CREATE TABLE knowledge_objective_plans (
 user_id TEXT NOT NULL,intent_id TEXT NOT NULL,plan_version TEXT NOT NULL,
 learning_plan_id TEXT NOT NULL,profile_version INTEGER NOT NULL,definition JSONB NOT NULL,
 PRIMARY KEY(user_id,intent_id),UNIQUE(user_id,intent_id,plan_version),
 FOREIGN KEY(user_id,learning_plan_id) REFERENCES knowledge_learning_plans(user_id,id),
 FOREIGN KEY(user_id,profile_version) REFERENCES profile_versions(user_id,version)
);
CREATE TABLE research_run_objectives (
 user_id TEXT NOT NULL,run_id TEXT NOT NULL,intent_id TEXT NOT NULL,plan_version TEXT NOT NULL,
 PRIMARY KEY(user_id,run_id),
 FOREIGN KEY(user_id,run_id) REFERENCES research_runs(user_id,id),
 FOREIGN KEY(user_id,intent_id,plan_version) REFERENCES knowledge_objective_plans(user_id,intent_id,plan_version)
);
`;
