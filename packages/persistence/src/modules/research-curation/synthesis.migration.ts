export const synthesisSchema = `
CREATE TABLE research_syntheses(user_id TEXT NOT NULL,run_id TEXT NOT NULL,version INTEGER NOT NULL,definition JSONB NOT NULL,PRIMARY KEY(user_id,run_id,version),FOREIGN KEY(user_id,run_id) REFERENCES research_runs(user_id,id));
CREATE TABLE research_synthesis_findings(user_id TEXT NOT NULL,run_id TEXT NOT NULL,id TEXT NOT NULL,definition JSONB NOT NULL,PRIMARY KEY(user_id,run_id,id),FOREIGN KEY(user_id,run_id) REFERENCES research_runs(user_id,id));
CREATE TABLE research_knowledge_relationships(user_id TEXT NOT NULL,run_id TEXT NOT NULL,id TEXT NOT NULL,definition JSONB NOT NULL,PRIMARY KEY(user_id,run_id,id),FOREIGN KEY(user_id,run_id) REFERENCES research_runs(user_id,id));
CREATE TABLE research_finding_claims(user_id TEXT NOT NULL,run_id TEXT NOT NULL,finding_id TEXT NOT NULL,claim_id TEXT NOT NULL,PRIMARY KEY(user_id,run_id,finding_id,claim_id),FOREIGN KEY(user_id,run_id,finding_id) REFERENCES research_synthesis_findings(user_id,run_id,id),FOREIGN KEY(user_id,run_id,claim_id) REFERENCES research_claims(user_id,run_id,id));
CREATE TABLE research_post_rankings(user_id TEXT NOT NULL,run_id TEXT NOT NULL,definition JSONB NOT NULL,PRIMARY KEY(user_id,run_id),FOREIGN KEY(user_id,run_id) REFERENCES research_runs(user_id,id));
CREATE TABLE research_synthesis_model_attempts(user_id TEXT NOT NULL,run_id TEXT NOT NULL,PRIMARY KEY(user_id,run_id),FOREIGN KEY(user_id,run_id) REFERENCES research_runs(user_id,id));
`;
