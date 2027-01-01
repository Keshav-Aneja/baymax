export const evidenceSchema = `
CREATE TABLE research_evidence_bundles(user_id TEXT NOT NULL,run_id TEXT NOT NULL,version INTEGER NOT NULL,definition JSONB NOT NULL,
 PRIMARY KEY(user_id,run_id,version),FOREIGN KEY(user_id,run_id) REFERENCES research_runs(user_id,id));
CREATE TABLE research_passages(user_id TEXT NOT NULL,run_id TEXT NOT NULL,id TEXT NOT NULL,document_id TEXT NOT NULL,document_version INTEGER NOT NULL,definition JSONB NOT NULL,
 PRIMARY KEY(user_id,run_id,id),FOREIGN KEY(user_id,run_id) REFERENCES research_runs(user_id,id),FOREIGN KEY(document_id,document_version) REFERENCES knowledge_document_versions(document_id,version));
CREATE TABLE research_claims(user_id TEXT NOT NULL,run_id TEXT NOT NULL,id TEXT NOT NULL,definition JSONB NOT NULL,
 PRIMARY KEY(user_id,run_id,id),FOREIGN KEY(user_id,run_id) REFERENCES research_runs(user_id,id));
CREATE TABLE research_evidence_references(user_id TEXT NOT NULL,run_id TEXT NOT NULL,id TEXT NOT NULL,claim_id TEXT NOT NULL,passage_id TEXT NOT NULL,definition JSONB NOT NULL,
 PRIMARY KEY(user_id,run_id,id),FOREIGN KEY(user_id,run_id,claim_id) REFERENCES research_claims(user_id,run_id,id),FOREIGN KEY(user_id,run_id,passage_id) REFERENCES research_passages(user_id,run_id,id));
CREATE TABLE research_claim_assessments(user_id TEXT NOT NULL,run_id TEXT NOT NULL,id TEXT NOT NULL,claim_id TEXT NOT NULL,definition JSONB NOT NULL,
 PRIMARY KEY(user_id,run_id,id),FOREIGN KEY(user_id,run_id,claim_id) REFERENCES research_claims(user_id,run_id,id));
CREATE TABLE research_knowledge_atoms(user_id TEXT NOT NULL,run_id TEXT NOT NULL,id TEXT NOT NULL,version INTEGER NOT NULL,definition JSONB NOT NULL,
 PRIMARY KEY(user_id,run_id,id,version),FOREIGN KEY(user_id,run_id) REFERENCES research_runs(user_id,id));
CREATE TABLE research_atom_claims(user_id TEXT NOT NULL,run_id TEXT NOT NULL,atom_id TEXT NOT NULL,atom_version INTEGER NOT NULL,claim_id TEXT NOT NULL,
 PRIMARY KEY(user_id,run_id,atom_id,atom_version,claim_id),FOREIGN KEY(user_id,run_id,atom_id,atom_version) REFERENCES research_knowledge_atoms(user_id,run_id,id,version),FOREIGN KEY(user_id,run_id,claim_id) REFERENCES research_claims(user_id,run_id,id));
CREATE TABLE research_atom_evidence(user_id TEXT NOT NULL,run_id TEXT NOT NULL,atom_id TEXT NOT NULL,atom_version INTEGER NOT NULL,reference_id TEXT NOT NULL,
 PRIMARY KEY(user_id,run_id,atom_id,atom_version,reference_id),FOREIGN KEY(user_id,run_id,atom_id,atom_version) REFERENCES research_knowledge_atoms(user_id,run_id,id,version),FOREIGN KEY(user_id,run_id,reference_id) REFERENCES research_evidence_references(user_id,run_id,id));
`;
