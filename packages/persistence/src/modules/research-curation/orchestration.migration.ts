export const orchestrationSchema = `
CREATE TABLE research_cycles(user_id TEXT NOT NULL,id TEXT NOT NULL,status TEXT NOT NULL,updated_at TIMESTAMPTZ NOT NULL,definition JSONB NOT NULL,PRIMARY KEY(user_id,id));
CREATE INDEX research_cycles_by_user ON research_cycles(user_id,updated_at DESC);
CREATE TABLE research_cycle_leases(user_id TEXT PRIMARY KEY,cycle_id TEXT NOT NULL,lease_id TEXT NOT NULL,expires_at TIMESTAMPTZ NOT NULL);
CREATE TABLE research_feedback(user_id TEXT NOT NULL,id TEXT NOT NULL,run_id TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL,definition JSONB NOT NULL,PRIMARY KEY(user_id,id),FOREIGN KEY(user_id,run_id) REFERENCES research_runs(user_id,id));
`;
