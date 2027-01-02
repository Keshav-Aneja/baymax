import { z } from "zod";
const Name = z.string().trim().min(1).max(160);
export const AssessmentQuestionBase = z
  .object({
    id: z
      .string()
      .trim()
      .min(1)
      .max(120)
      .regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/),
    conceptId: Name,
    prompt: z.string().trim().min(1).max(1000),
    options: z.array(z.string().trim().min(1).max(500)).min(2).max(6),
    correctIndex: z.number().int().nonnegative(),
    explanation: z.string().trim().min(1).max(1000),
    misconceptions: z.array(z.string().trim().max(250)).max(6).default([]),
  })
  .strict();
export const AssessmentQuestion = AssessmentQuestionBase.superRefine(
  (q, ctx) => {
    if (q.correctIndex >= q.options.length)
      ctx.addIssue({
        code: "custom",
        path: ["correctIndex"],
        message: "Correct answer must be one of the options",
      });
    if (q.misconceptions.length && q.misconceptions.length !== q.options.length)
      ctx.addIssue({
        code: "custom",
        path: ["misconceptions"],
        message: "Provide one misconception label per option or none",
      });
    if (
      new Set(q.options.map((x) => x.toLowerCase())).size !== q.options.length
    )
      ctx.addIssue({
        code: "custom",
        path: ["options"],
        message: "Options must be distinct",
      });
  },
);
export type AssessmentQuestion = z.infer<typeof AssessmentQuestion>;
export const KnowledgeState = z.object({
  conceptId: Name,
  level: z.enum(["developing", "familiar", "mastered"]),
  score: z.number().min(0).max(1),
  confidence: z.number().min(0).max(1),
  distinctQuestions: z.number().int().nonnegative(),
  attempts: z.number().int().nonnegative(),
  recall: z.object({
    attempts: z.number().int().nonnegative(),
    correct: z.number().int().nonnegative(),
  }),
  misconceptions: z.array(
    z.object({
      label: z.string().min(1).max(250),
      evidenceIds: z.array(z.string()),
      active: z.boolean(),
    }),
  ),
  evidenceIds: z.array(z.string()),
  updatedAt: z.string().datetime({ offset: true }),
  nextReviewAt: z.string().datetime({ offset: true }),
});
export type KnowledgeState = z.infer<typeof KnowledgeState>;
export const KnowledgeGap = z.object({
  conceptId: Name,
  reason: z.enum([
    "unassessed",
    "developing",
    "recall-due",
    "review-misconception",
  ]),
  evidenceIds: z.array(z.string()),
});
