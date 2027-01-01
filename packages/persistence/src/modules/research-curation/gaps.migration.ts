export const gapSchema = `
CREATE TABLE research_gaps(user_id TEXT NOT NULL,run_id TEXT NOT NULL,id TEXT NOT NULL,status TEXT NOT NULL,definition JSONB NOT NULL,PRIMARY KEY(user_id,run_id,id),FOREIGN KEY(user_id,run_id) REFERENCES research_runs(user_id,id));
CREATE TABLE research_gap_documents(user_id TEXT NOT NULL,run_id TEXT NOT NULL,gap_id TEXT NOT NULL,document_id TEXT NOT NULL,document_version INTEGER NOT NULL,PRIMARY KEY(user_id,run_id,gap_id,document_id,document_version),FOREIGN KEY(user_id,run_id,gap_id) REFERENCES research_gaps(user_id,run_id,id),FOREIGN KEY(document_id,document_version) REFERENCES knowledge_document_versions(document_id,version));
CREATE TABLE research_gap_reports(user_id TEXT NOT NULL,run_id TEXT NOT NULL,version INTEGER NOT NULL,definition JSONB NOT NULL,PRIMARY KEY(user_id,run_id,version),FOREIGN KEY(user_id,run_id) REFERENCES research_runs(user_id,id));
`;
