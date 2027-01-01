export const gatewaySchema = `
CREATE TABLE IF NOT EXISTS research_tool_executions (
  id text PRIMARY KEY,
  user_id text NOT NULL,
  provider text NOT NULL,
  started_at timestamptz NOT NULL,
  reserved boolean NOT NULL,
  status text NOT NULL CHECK (status IN ('reserved','succeeded','failed','deferred')),
  definition jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS research_tool_execution_quota
  ON research_tool_executions(provider, started_at DESC) WHERE reserved;
CREATE INDEX IF NOT EXISTS research_tool_execution_history
  ON research_tool_executions(user_id, started_at DESC);
`;
