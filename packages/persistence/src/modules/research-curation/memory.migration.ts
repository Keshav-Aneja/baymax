export const memorySchema = `
CREATE TABLE research_memory(scope TEXT NOT NULL,id TEXT NOT NULL,version INTEGER NOT NULL,status TEXT NOT NULL,review_after TIMESTAMPTZ NOT NULL,document_id TEXT NOT NULL,document_version INTEGER NOT NULL,assertion TEXT NOT NULL,definition JSONB NOT NULL,PRIMARY KEY(scope,id,version),FOREIGN KEY(document_id,document_version) REFERENCES knowledge_document_versions(document_id,version));
CREATE INDEX research_memory_scope_status ON research_memory(scope,status,review_after);
CREATE INDEX research_memory_search ON research_memory USING gin(to_tsvector('simple', assertion));
CREATE INDEX research_memory_documents ON research_memory(document_id,document_version);
CREATE TABLE research_package_freshness(user_id TEXT NOT NULL,package_id TEXT NOT NULL,version INTEGER NOT NULL,definition JSONB NOT NULL,PRIMARY KEY(user_id,package_id,version),FOREIGN KEY(user_id,package_id,version) REFERENCES research_knowledge_packages(user_id,id,version));
`;
