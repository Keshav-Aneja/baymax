export const emergingSchema = `
CREATE TABLE emerging_observations (
 user_id TEXT NOT NULL, execution_id TEXT NOT NULL, observed_at TIMESTAMPTZ NOT NULL,
 definition JSONB NOT NULL, PRIMARY KEY(user_id,execution_id)
);
CREATE INDEX emerging_observations_owner ON emerging_observations(user_id,observed_at DESC);
CREATE TABLE emerging_signals (
 user_id TEXT NOT NULL, provider TEXT NOT NULL, source_id TEXT NOT NULL,
 target_url TEXT NOT NULL, first_seen_at TIMESTAMPTZ NOT NULL,last_seen_at TIMESTAMPTZ NOT NULL,
 definition JSONB NOT NULL,PRIMARY KEY(user_id,provider,source_id,target_url)
);
CREATE INDEX emerging_signals_owner ON emerging_signals(user_id,last_seen_at DESC,provider,source_id);
CREATE INDEX emerging_signals_target ON emerging_signals(user_id,target_url);
`;
