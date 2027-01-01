import { z } from "zod";
import { Depth } from "./preferences";
export const ContextKind = z.enum(["focus", "project", "session"]);
export const ContextEntry = z.object({
  key: z.string(),
  kind: ContextKind,
  label: z.string(),
  topicId: z.string().optional(),
  budgetMinutes: z.number().int().min(1).max(240).optional(),
  depthOverride: Depth.optional(),
  origin: z.enum(["explicit", "inferred"]),
  status: z.enum(["active", "cleared"]),
  expiresAt: z.string().datetime({ offset: true }),
  updatedAt: z.string().datetime({ offset: true }),
  evidenceIds: z.array(z.string()),
});
export type ContextEntry = z.infer<typeof ContextEntry>;
export const ContextSetting = z
  .object({
    key: z
      .string()
      .min(1)
      .max(120)
      .regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/),
    kind: ContextKind,
    label: z.string().trim().min(1).max(160),
    topicId: z.string().optional(),
    budgetMinutes: z.number().int().min(1).max(240).optional(),
    depthOverride: Depth.optional(),
    ttlMinutes: z.number().int().min(1).max(43200),
  })
  .strict();
