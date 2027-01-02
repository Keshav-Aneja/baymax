export const scholarlySchema = `
CREATE TABLE scholarly_observations (
 user_id TEXT NOT NULL, execution_id TEXT NOT NULL, observed_at TIMESTAMPTZ NOT NULL,
 definition JSONB NOT NULL, PRIMARY KEY(user_id,execution_id)
);
CREATE INDEX scholarly_observations_owner_time ON scholarly_observations(user_id,observed_at DESC);
CREATE TABLE scholarly_work_aliases (
 user_id TEXT NOT NULL, openalex_id TEXT NOT NULL, doi TEXT NOT NULL,
 PRIMARY KEY(user_id,openalex_id)
);
CREATE INDEX scholarly_alias_openalex ON scholarly_work_aliases(openalex_id,doi);
CREATE INDEX scholarly_alias_doi ON scholarly_work_aliases(doi,openalex_id);
CREATE TABLE scholarly_citation_edges (
 user_id TEXT NOT NULL,citing TEXT NOT NULL,cited TEXT NOT NULL,execution_id TEXT NOT NULL,
 PRIMARY KEY(user_id,citing,cited),
 FOREIGN KEY(user_id,execution_id) REFERENCES scholarly_observations(user_id,execution_id)
);
CREATE INDEX scholarly_edges_incoming ON scholarly_citation_edges(user_id,cited,citing);
CREATE TABLE scholarly_publication_warnings (
 identity TEXT NOT NULL, kind TEXT NOT NULL, source TEXT NOT NULL,notice_doi TEXT NOT NULL DEFAULT '',
 observed_at TIMESTAMPTZ NOT NULL, PRIMARY KEY(identity,kind,source,notice_doi)
);
`;
