import type { z } from "zod";
import { vectorHit } from "./embedding.validators.ts";

export function mapVectorHit(row: z.infer<typeof vectorHit>) {
  return {
    documentId: row.document_id,
    documentVersion: row.document_version,
    distance: row.distance,
    document: row.definition,
  };
}
