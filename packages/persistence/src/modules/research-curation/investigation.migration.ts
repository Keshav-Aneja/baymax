export const investigationSchema = `
CREATE TABLE research_briefs(user_id TEXT NOT NULL,run_id TEXT NOT NULL,definition JSONB NOT NULL,
 PRIMARY KEY(user_id,run_id),FOREIGN KEY(user_id,run_id) REFERENCES research_runs(user_id,id));
CREATE TABLE research_question_results(user_id TEXT NOT NULL,run_id TEXT NOT NULL,question_id TEXT NOT NULL,definition JSONB NOT NULL,
 PRIMARY KEY(user_id,run_id,question_id),FOREIGN KEY(user_id,run_id) REFERENCES research_briefs(user_id,run_id));
CREATE TABLE research_run_leases(user_id TEXT NOT NULL,run_id TEXT NOT NULL,lease_id TEXT NOT NULL,expires_at TEXT NOT NULL,
 PRIMARY KEY(user_id,run_id),FOREIGN KEY(user_id,run_id) REFERENCES research_runs(user_id,id));
`;
