export const verificationSchema = `
CREATE TABLE research_verification_reports(user_id TEXT NOT NULL,run_id TEXT NOT NULL,mode TEXT NOT NULL,checked_at TIMESTAMPTZ NOT NULL,definition JSONB NOT NULL,PRIMARY KEY(user_id,run_id,mode));
CREATE TABLE research_verification_pairs(user_id TEXT NOT NULL,fingerprint TEXT NOT NULL,document_id TEXT NOT NULL,document_version INTEGER NOT NULL,definition JSONB NOT NULL,PRIMARY KEY(user_id,fingerprint),FOREIGN KEY(document_id,document_version) REFERENCES knowledge_document_versions(document_id,version));
CREATE INDEX research_verified_source ON research_verification_pairs(user_id,document_id,document_version);
`;
