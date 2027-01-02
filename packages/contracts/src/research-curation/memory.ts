import { EmbeddingVector } from "../knowledge-opportunities";
import { z } from "zod";
import { Id, IsoTime } from "../user-preference-engine/identity";
import { EvidencePassage } from "./evidence";
export const ReusablePassage = EvidencePassage.omit({
  sourceIds: true,
  quarantined: true,
  independenceGroupId: true,
});
export type ReusablePassage = z.infer<typeof ReusablePassage>;
export const ResearchMemoryEntry = z.object({
  id: Id,
  version: z.number().int().positive(),
  scope: z.string(),
  assertion: z.string().min(5).max(1200),
  passage: ReusablePassage,
  status: z.enum(["active", "needs_review", "superseded", "withdrawn"]),
  reviewAfter: IsoTime,
  recordedAt: IsoTime,
  epistemicStatus: z.literal("source-reported"),
});
export type ResearchMemoryEntry = z.infer<typeof ResearchMemoryEntry>;
export const PackageFreshness = z.object({
  packageId: Id,
  version: z.number().int().positive(),
  status: z.enum(["current", "needs_review", "blocked"]),
  reasons: z.string().array(),
  checkedAt: IsoTime,
});
export type PackageFreshness = z.infer<typeof PackageFreshness>;
export const MemoryReport = z.object({
  entries: ResearchMemoryEntry.array(),
  packageFreshness: PackageFreshness.optional(),
  privateCount: z.number().int().nonnegative(),
  publicCount: z.number().int().nonnegative(),
});
export type MemoryReport = z.infer<typeof MemoryReport>;
export const MemorySearchRequest = z
  .object({
    query: z.string().trim().max(300).default(""),
    embedding: EmbeddingVector.optional(),
    limit: z.number().int().min(1).max(100).default(30),
  })
  .strict();
export type MemorySearchRequest = z.infer<typeof MemorySearchRequest>;
