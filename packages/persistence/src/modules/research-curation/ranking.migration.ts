export const researchSchema = `
CREATE TABLE research_ranking_batches (
 user_id TEXT NOT NULL,id TEXT NOT NULL,profile_version INTEGER NOT NULL,ranked_at TEXT NOT NULL,definition JSONB NOT NULL,
 PRIMARY KEY(user_id,id), FOREIGN KEY(user_id,profile_version) REFERENCES profile_versions(user_id,version)
);
CREATE TABLE research_ranking_decisions (
 user_id TEXT NOT NULL,batch_id TEXT NOT NULL,opportunity_id TEXT NOT NULL,ordinal INTEGER NOT NULL,definition JSONB NOT NULL,
 PRIMARY KEY(user_id,batch_id,opportunity_id),
 FOREIGN KEY(user_id,batch_id) REFERENCES research_ranking_batches(user_id,id),
 FOREIGN KEY(user_id,opportunity_id) REFERENCES knowledge_opportunity_bank(user_id,id),
 UNIQUE(user_id,batch_id,ordinal)
);
CREATE TABLE research_runs (
 user_id TEXT NOT NULL,id TEXT NOT NULL,batch_id TEXT NOT NULL,opportunity_id TEXT NOT NULL,status TEXT NOT NULL,
 updated_at TEXT NOT NULL,definition JSONB NOT NULL,
 PRIMARY KEY(user_id,id),
 FOREIGN KEY(user_id,batch_id,opportunity_id) REFERENCES research_ranking_decisions(user_id,batch_id,opportunity_id),
 CHECK(status IN ('pending','planning','retrieving','analyzing','verifying','synthesizing','checking_gaps','curating','validating','completed','deferred','budget_exhausted','blocked','failed','cancelled'))
);
CREATE UNIQUE INDEX research_active_opportunity ON research_runs(user_id,opportunity_id)
 WHERE status IN ('pending','planning','retrieving','analyzing','verifying','synthesizing','checking_gaps','curating','validating');
CREATE INDEX research_batches_by_user ON research_ranking_batches(user_id,ranked_at DESC);
CREATE INDEX research_runs_by_user ON research_runs(user_id,updated_at DESC);
`;
