export const acquisitionSchema = `
CREATE TABLE knowledge_extractions (
 user_id TEXT NOT NULL, document_id TEXT NOT NULL, document_version INTEGER NOT NULL,
 execution_id TEXT NOT NULL, observed_at TIMESTAMPTZ NOT NULL,
 definition JSONB NOT NULL, PRIMARY KEY(user_id,execution_id),
 FOREIGN KEY(document_id,document_version) REFERENCES knowledge_document_versions(document_id,version)
);
CREATE INDEX knowledge_extractions_version ON knowledge_extractions(user_id,document_id,document_version,observed_at,execution_id);
`;
