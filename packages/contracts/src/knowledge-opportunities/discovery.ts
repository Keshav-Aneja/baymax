import { z } from "zod";
import { Id } from "../user-preference-engine/identity";
import { Document } from "./sources";
export const DiscoveryQuery = z
  .object({
    query: z.string().trim().min(1).max(300),
    limit: z.number().int().min(1).max(100).default(20),
  })
  .strict();
export type DiscoveryQuery = z.infer<typeof DiscoveryQuery>;
export const DiscoveryMatch = z.object({
  document: Document,
  score: z.number().min(0).max(1),
  methods: z.array(z.enum(["full-text", "lexical-similarity"])),
  sourceIds: z.array(Id),
  relatedDocumentIds: z.array(Id),
  overlappingDocumentIds: z.array(Id),
});
export type DiscoveryMatch = z.infer<typeof DiscoveryMatch>;
