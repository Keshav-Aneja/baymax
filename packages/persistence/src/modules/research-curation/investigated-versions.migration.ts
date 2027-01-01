/** Candidate-only durable evidence-slot ledger; legacy usage is not backfilled. */
export const investigatedVersionsSchema = `
CREATE TABLE research_investigated_versions (
 user_id TEXT NOT NULL, run_id TEXT NOT NULL, document_id TEXT NOT NULL, document_version INTEGER NOT NULL,
 PRIMARY KEY(user_id,run_id,document_id,document_version),
 FOREIGN KEY(user_id,run_id) REFERENCES research_runs(user_id,id),
 FOREIGN KEY(document_id,document_version) REFERENCES knowledge_document_versions(document_id,version)
);
`;
