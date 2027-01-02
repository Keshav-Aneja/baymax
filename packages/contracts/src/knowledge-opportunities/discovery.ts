import { z } from "zod";
import { Id } from "../user-preference-engine/identity";
import { Document } from "./sources";
import { EmergingOrigin } from "./emerging";
export const EmbeddingVector = z
  .object({
    model: z.string().min(1).max(200),
    values: z
      .array(z.number().finite())
      .min(1)
      .max(16000)
      .refine(
        (values) => values.some((value) => value !== 0),
        "Embedding must have nonzero norm",
      ),
  })
  .strict();
export type EmbeddingVector = z.infer<typeof EmbeddingVector>;
export const DiscoveryQuery = z
  .object({
    query: z.string().trim().min(1).max(300),
    limit: z.number().int().min(1).max(100).default(20),
    embedding: EmbeddingVector.optional(),
  })
  .strict();
export type DiscoveryQuery = z.infer<typeof DiscoveryQuery>;
export const DiscoveryMatch = z.object({
  document: Document,
  score: z.number().min(0).max(1),
  methods: z.array(
    z.enum(["full-text", "lexical-similarity", "semantic-vector"]),
  ),
  sourceIds: z.array(Id),
  discoveryOrigins: EmergingOrigin.array().max(10).optional(),
  relatedDocumentIds: z.array(Id),
  overlappingDocumentIds: z.array(Id),
});
export type DiscoveryMatch = z.infer<typeof DiscoveryMatch>;
