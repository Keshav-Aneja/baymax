import { z } from "zod";
import { Id, IsoTime } from "../user-preference-engine/identity";
import { Depth } from "../user-preference-engine/preferences";
const ids = (min: number, max: number) =>
  Id.array()
    .min(min)
    .max(max)
    .refine((xs) => new Set(xs).size === xs.length, "Duplicate IDs");
const plain = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine(
      (v) =>
        !/<\s*\/?\s*[a-z!][^>]*>|javascript\s*:|data\s*:\s*text\/html/i.test(v),
      "Reviewed content must be plain text",
    );
export const SupportRef = z
  .object({
    documentId: Id,
    documentVersion: z.number().int().positive(),
    field: z.literal("description"),
    start: z.number().int().nonnegative(),
    end: z.number().int().positive(),
    exactText: plain(1200),
    criterionId: Id,
  })
  .strict()
  .refine(
    (r) => r.end > r.start && r.end - r.start === r.exactText.length,
    "Exact support offset mismatch",
  );
export type SupportRef = z.infer<typeof SupportRef>;
export const Block = z
  .object({
    kind: z.enum(["explanation", "example", "limitation"]),
    text: plain(1200),
    support: SupportRef.array().min(1).max(16),
  })
  .strict();
export type Block = z.infer<typeof Block>;
export const Material = z
  .object({
    id: Id,
    revision: Id,
    conceptId: Id,
    outcome: plain(500),
    criterionIds: ids(1, 32),
    planVersion: Id,
    level: Depth,
    requiredConceptIds: ids(0, 20),
    blocks: Block.array().min(1).max(12),
    checkId: Id,
    answerSupport: SupportRef.array().min(1).max(16),
    review: z
      .object({
        version: Id,
        reviewedAt: IsoTime,
        approved: z.literal(true),
        // Exact scope/relationship maps are owner-attested separately from mere source attribution.
        mappings: z
          .object({ criterionId: Id, justification: plain(500) })
          .strict()
          .array()
          .max(32)
          .default([]),
      })
      .strict(),
  })
  .strict()
  .superRefine((m, ctx) => {
    const refs = [...m.blocks.flatMap((b) => b.support), ...m.answerSupport];
    if (
      refs.some((r) => !m.criterionIds.includes(r.criterionId)) ||
      m.criterionIds.some((id) => !refs.some((r) => r.criterionId === id)) ||
      new Set(m.review.mappings.map((r) => r.criterionId)).size !==
        m.review.mappings.length ||
      m.review.mappings.some((r) => !m.criterionIds.includes(r.criterionId))
    )
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "Material source, check or mapping is outside the requested criteria",
      });
  });
export type Material = z.infer<typeof Material>;
export const StoredMaterial = z
  .object({
    material: Material,
    ownerId: Id,
    questionRevision: Id,
    createdAt: IsoTime,
  })
  .strict();
export type StoredMaterial = z.infer<typeof StoredMaterial>;
export const MaterialReceipt = z.object({ id: Id, revision: Id }).strict();
export type MaterialReceipt = z.infer<typeof MaterialReceipt>;
