export const criterionGapsSchema = `
CREATE TABLE research_search_groups(
  user_id TEXT NOT NULL,run_id TEXT NOT NULL,group_id TEXT NOT NULL,ordinal INTEGER NOT NULL,definition JSONB NOT NULL,
  PRIMARY KEY(user_id,run_id,group_id),UNIQUE(user_id,run_id,ordinal),
  FOREIGN KEY(user_id,run_id) REFERENCES research_runs(user_id,id)
);
CREATE TABLE research_criterion_actions(
  user_id TEXT NOT NULL,run_id TEXT NOT NULL,gap_id TEXT NOT NULL,criterion_id TEXT NOT NULL,action_key TEXT NOT NULL,ordinal INTEGER NOT NULL,definition JSONB NOT NULL,
  PRIMARY KEY(user_id,run_id,gap_id),UNIQUE(user_id,run_id,action_key),UNIQUE(user_id,run_id,ordinal),
  FOREIGN KEY(user_id,run_id,gap_id) REFERENCES research_gaps(user_id,run_id,id)
);
`;
