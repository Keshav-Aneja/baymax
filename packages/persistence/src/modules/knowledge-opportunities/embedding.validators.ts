import { z } from "zod";

import {
  Document,
  EmbeddingVector,
} from "@baymax/contracts/knowledge-opportunities";
export const embeddingInput = EmbeddingVector;
export const vectorHit = z.object({
  document_id: z.string(),
  document_version: z.number().int().positive(),
  distance: z.number().finite(),
  definition: Document,
});
