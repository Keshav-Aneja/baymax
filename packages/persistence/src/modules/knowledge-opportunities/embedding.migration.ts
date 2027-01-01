export const vectorSchema = `
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA public;
CREATE TABLE knowledge_document_embeddings (
  document_id TEXT NOT NULL,
  document_version INTEGER NOT NULL,
  model TEXT NOT NULL CHECK(length(model) > 0),
  dimensions INTEGER NOT NULL CHECK(dimensions > 0),
  embedding VECTOR NOT NULL,
  PRIMARY KEY(document_id,document_version,model),
  FOREIGN KEY(document_id,document_version) REFERENCES knowledge_document_versions(document_id,version),
  CHECK(vector_dims(embedding) = dimensions),
  CHECK(vector_norm(embedding) > 0)
);
CREATE INDEX knowledge_embeddings_model ON knowledge_document_embeddings(model,dimensions);
`;
