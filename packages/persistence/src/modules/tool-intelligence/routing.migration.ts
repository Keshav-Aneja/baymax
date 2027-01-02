export const routingSchema = `
CREATE TABLE research_routing_plans(
 user_id TEXT NOT NULL,id TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL,definition JSONB NOT NULL,
 PRIMARY KEY(user_id,id)
);
CREATE TABLE research_routing_runs(
 user_id TEXT NOT NULL,id TEXT NOT NULL,plan_id TEXT NOT NULL,updated_at TIMESTAMPTZ NOT NULL,definition JSONB NOT NULL,
 PRIMARY KEY(user_id,id),UNIQUE(user_id,plan_id),
 FOREIGN KEY(user_id,plan_id) REFERENCES research_routing_plans(user_id,id)
);
CREATE INDEX research_routing_runs_owner ON research_routing_runs(user_id,updated_at DESC);
`;
