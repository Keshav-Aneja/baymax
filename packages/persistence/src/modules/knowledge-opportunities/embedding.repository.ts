import { evidencePrefilter } from "./discovery.repository.ts";
import type { PgSession } from "../../postgres/database.service.ts";
import { embeddingInput, vectorHit } from "./embedding.validators.ts";
import { mapVectorHit } from "./embedding.mappers.ts";
import { userScope } from "@baymax/knowledge-opportunity-engine/policies/sources";

export class DocumentEmbeddings {
  constructor(private readonly db: PgSession) {}

  async save(
    userId: string,
    documentId: string,
    documentVersion: number,
    model: string,
    values: readonly number[],
  ): Promise<boolean> {
    const input = embeddingInput.parse({ model, values });
    const inserted = await this.db.execute(
      `INSERT INTO knowledge_document_embeddings(document_id,document_version,model,dimensions,embedding)
       SELECT d.id,v.version,$4,$5,$6::vector FROM knowledge_documents d
       JOIN knowledge_document_versions v ON v.document_id=d.id
       WHERE d.id=$2 AND v.version=$3 AND d.scope IN ('public',$1)
       ON CONFLICT(document_id,document_version,model) DO NOTHING`,
      [
        userScope(userId),
        documentId,
        documentVersion,
        input.model,
        input.values.length,
        JSON.stringify(input.values),
      ],
    );
    return inserted === 1;
  }

  async nearest(
    userId: string,
    model: string,
    values: readonly number[],
    limit: number,
    evidenceOnly = false,
  ) {
    const input = embeddingInput.parse({ model, values });
    if (!Number.isInteger(limit) || limit < 1 || limit > 100)
      throw new Error("Invalid vector search limit");
    const rows = await this.db.rows(
      `SELECT e.document_id,e.document_version,d.definition,e.embedding <=> $4::vector AS distance
       FROM knowledge_document_embeddings e JOIN knowledge_documents d ON d.id=e.document_id
       WHERE d.scope IN ('public',$1) AND e.model=$2 AND e.dimensions=$3 AND e.document_version=d.version
       ${evidenceOnly ? "AND " + evidencePrefilter : ""}
       ORDER BY distance,e.document_id LIMIT $5`,
      [
        userScope(userId),
        input.model,
        input.values.length,
        JSON.stringify(input.values),
        limit,
      ],
    );
    return vectorHit.array().parse(rows).map(mapVectorHit);
  }
}
