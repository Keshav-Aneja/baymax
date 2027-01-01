export const discoveryMigration = `
CREATE TABLE IF NOT EXISTS knowledge_identity (
  scope TEXT NOT NULL, identity TEXT NOT NULL, document_id TEXT NOT NULL REFERENCES knowledge_documents(id),
  PRIMARY KEY(scope,identity)
);
INSERT OR IGNORE INTO knowledge_identity(scope,identity,document_id)
 SELECT scope,'url:'||canonical_url,id FROM knowledge_documents ORDER BY discovered_at,id;
INSERT OR IGNORE INTO knowledge_identity(scope,identity,document_id)
 SELECT scope,'doi:'||lower(trim(json_extract(definition,'$.content.doi'))),id FROM knowledge_documents WHERE json_extract(definition,'$.content.doi') IS NOT NULL ORDER BY discovered_at,id;
INSERT OR IGNORE INTO knowledge_identity(scope,identity,document_id)
 SELECT scope,'external:'||json_extract(definition,'$.sourceId')||':'||json_extract(definition,'$.content.externalId'),id FROM knowledge_documents WHERE json_extract(definition,'$.content.externalId') IS NOT NULL ORDER BY discovered_at,id;
CREATE VIRTUAL TABLE IF NOT EXISTS knowledge_fts USING fts5(document_id UNINDEXED,title,description,authors);
INSERT INTO knowledge_fts(document_id,title,description,authors)
 SELECT d.id,json_extract(d.definition,'$.content.title'),coalesce(json_extract(d.definition,'$.content.description'),''),coalesce(json_extract(d.definition,'$.content.authors'),'')
 FROM knowledge_documents d WHERE NOT EXISTS (SELECT 1 FROM knowledge_fts f WHERE f.document_id=d.id);
CREATE TRIGGER IF NOT EXISTS knowledge_fts_insert AFTER INSERT ON knowledge_documents BEGIN
 INSERT INTO knowledge_fts(document_id,title,description,authors) VALUES(new.id,json_extract(new.definition,'$.content.title'),coalesce(json_extract(new.definition,'$.content.description'),''),coalesce(json_extract(new.definition,'$.content.authors'),''));
END;
CREATE TRIGGER IF NOT EXISTS knowledge_fts_update AFTER UPDATE OF definition ON knowledge_documents BEGIN
 DELETE FROM knowledge_fts WHERE document_id=new.id;
 INSERT INTO knowledge_fts(document_id,title,description,authors) VALUES(new.id,json_extract(new.definition,'$.content.title'),coalesce(json_extract(new.definition,'$.content.description'),''),coalesce(json_extract(new.definition,'$.content.authors'),''));
END;
`;
