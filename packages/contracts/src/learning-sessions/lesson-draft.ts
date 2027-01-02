import { z } from "zod";
import { Id, IsoTime } from "../user-preference-engine/identity";

const plain = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine(
      (value) =>
        !/<\s*\/?\s*(?:script|iframe|object|embed|img|style|svg|link|meta|html|body|a)\b[^>]*>|javascript\s*:/i.test(
          value,
        ),
      "Unsafe markup is not instructional text",
    );
const ids = (min: number, max: number) =>
  Id.array()
    .min(min)
    .max(max)
    .refine(
      (values) => values.length === new Set(values).size,
      "Duplicate IDs",
    );
// Some structured LLM responses encode decimal operands as strings. Parse only
// exact finite decimal literals (never empty, booleans, unit-bearing text or expressions).
const number = z
  .union([
    z.number(),
    z
      .string()
      .regex(/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/)
      .transform(Number),
  ])
  .pipe(z.number().finite().min(-1e15).max(1e15));

export const InstructionCriterion = z
  .object({ id: Id, description: plain(1200) })
  .strict();
export const LessonSessionBinding = z
  .object({
    curriculumId: Id,
    curriculumRevision: Id,
    objectiveId: Id,
    objectiveRevision: Id,
    title: plain(200),
    ordinal: z.number().int().min(1).max(7).optional(),
    minutes: z.number().int().min(5).max(180),
    criteria: InstructionCriterion.array().min(1).max(12),
    preparation: plain(300).array().max(12),
  })
  .strict()
  .refine(
    ({ criteria }) =>
      criteria.length === new Set(criteria.map(({ id }) => id)).size,
    "Duplicate criteria",
  );

export const LessonSourceKind = z.enum([
  "official-docs",
  "engineering-blog",
  "repository",
  "paper",
  "other",
]);
const publicUrl = z
  .string()
  .url()
  .max(2000)
  .refine((value) => {
    const url = new URL(value);
    return (
      ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password
    );
  }, "Invalid source URL");
export const LessonSource = z
  .object({
    id: Id,
    title: plain(400),
    url: publicUrl,
    kind: LessonSourceKind,
  })
  .strict();
export const LessonEvidence = LessonSource.extend({
  excerpt: z
    .string()
    .min(1)
    .max(6000)
    .refine((value) => value.trim().length > 0),
  version: z.union([z.number().int().positive(), plain(200)]),
  locator: plain(400),
  // Exact scoped corpus binding; manual authoring probes may omit all four,
  // but owner approval requires every evidence reference to carry them.
  documentId: Id.optional(),
  start: z.number().int().nonnegative().optional(),
  end: z.number().int().positive().optional(),
  contentHash: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
})
  .strict()
  .superRefine((e, ctx) => {
    const bound =
      e.documentId !== undefined ||
      e.start !== undefined ||
      e.end !== undefined ||
      e.contentHash !== undefined;
    if (
      bound &&
      (e.documentId === undefined ||
        e.start === undefined ||
        e.end === undefined ||
        e.contentHash === undefined ||
        typeof e.version !== "number" ||
        e.end - e.start !== e.excerpt.length)
    )
      ctx.addIssue({
        code: "custom",
        message: "Incomplete or inconsistent exact corpus evidence binding",
      });
  });
export const LessonAuthoringInput = z
  .object({
    goal: plain(1600),
    learnerContext: plain(4000),
    session: LessonSessionBinding,
    evidence: LessonEvidence.array().min(1).max(24),
  })
  .strict()
  .refine(
    ({ evidence }) =>
      evidence.length === new Set(evidence.map(({ id }) => id)).size,
    "Duplicate source identifiers",
  )
  .refine(
    ({ evidence }) =>
      evidence.reduce((total, source) => total + source.excerpt.length, 0) <=
      40000,
    "Source packet too large",
  );
export type LessonAuthoringInput = z.infer<typeof LessonAuthoringInput>;

const CommonBlock = z.object({
  id: Id,
  title: plain(180),
  body: plain(2200),
  minutes: z.number().int().min(1).max(150),
  criterionIds: ids(1, 12),
  // Exact excerpt references; the model proposes these bindings, the critic reviews their semantic fit.
  sourceIds: ids(1, 12),
});
const mechanismStep = z
  .object({
    label: plain(120),
    detail: plain(500),
    sourceIds: ids(1, 8),
  })
  .strict();

// Deliberately small matrices make a worked tensor/attention example
// inspectable, bounded and safe to validate without executing model code.
const numericMatrix = number
  .array()
  .min(1)
  .max(8)
  .array()
  .min(1)
  .max(8)
  .refine(
    (rows) => rows.every((row) => row.length === rows[0]?.length),
    "Matrix must be rectangular",
  );
const maskedMatrix = z
  .union([number, z.null()])
  .array()
  .min(1)
  .max(8)
  .array()
  .min(1)
  .max(8)
  .refine(
    (rows) => rows.every((row) => row.length === rows[0]?.length),
    "Masked matrix must be rectangular",
  );
const booleanMatrix = z
  .boolean()
  .array()
  .min(1)
  .max(8)
  .array()
  .min(1)
  .max(8)
  .refine(
    (rows) => rows.every((row) => row.length === rows[0]?.length),
    "Mask must be rectangular",
  );
const matrixCommon = z.object({
  label: plain(180),
  unit: plain(80),
  computedBy: z.literal("deterministic-matrix-v1").optional(),
  stepId: Id.optional(),
  inputRefs: z
    .object({
      left: Id.optional(),
      right: Id.optional(),
      matrix: Id.optional(),
      logits: Id.optional(),
    })
    .strict()
    .optional(),
});
export const MatrixCalculation = z.discriminatedUnion("operation", [
  matrixCommon
    .extend({
      operation: z.literal("matmul"),
      left: numericMatrix,
      right: numericMatrix,
      result: numericMatrix,
    })
    .strict(),
  matrixCommon
    .extend({
      operation: z.literal("scale"),
      matrix: numericMatrix,
      factor: number,
      result: numericMatrix,
    })
    .strict(),
  matrixCommon
    .extend({
      operation: z.literal("transpose"),
      matrix: numericMatrix,
      result: numericMatrix,
    })
    .strict(),
  matrixCommon
    .extend({
      operation: z.literal("mask"),
      matrix: numericMatrix,
      allowed: booleanMatrix,
      result: maskedMatrix,
    })
    .strict(),
  matrixCommon
    .extend({
      operation: z.literal("row-softmax"),
      logits: maskedMatrix,
      result: numericMatrix,
    })
    .strict(),
]);
export type MatrixCalculation = z.infer<typeof MatrixCalculation>;
export const MatrixReferenceArtifact = z
  .object({
    version: z.literal("deterministic-matrix-v1"),
    rows: z
      .object({
        blockId: Id,
        stepId: Id,
        label: plain(180),
        result: maskedMatrix,
      })
      .strict()
      .array()
      .min(1)
      .max(36),
  })
  .strict();
export type MatrixReferenceArtifact = z.infer<typeof MatrixReferenceArtifact>;

export const LessonBlock = z
  .discriminatedUnion("kind", [
    CommonBlock.extend({ kind: z.literal("explanation") }).strict(),
    CommonBlock.extend({
      kind: z.literal("mechanism"),
      steps: mechanismStep.array().min(2).max(8),
    }).strict(),
    CommonBlock.extend({
      kind: z.literal("worked-example"),
      assumptions: z
        .object({
          label: plain(120),
          value: z.union([number, plain(400)]),
          unit: plain(80),
        })
        .strict()
        .array()
        .min(1)
        .max(10),
      calculations: z
        .object({
          label: plain(180),
          left: number,
          operator: z.enum(["+", "-", "*", "/"]),
          right: number,
          result: number,
          unit: plain(80),
        })
        .strict()
        .array()
        .max(12)
        .default([]),
      matrixCalculations: MatrixCalculation.array().max(12).default([]),
      // A conceptual worked example (e.g. tokenizing a string) is an
      // inspectable sequence of observations, not arbitrary arithmetic or code.
      reasoning: z
        .object({
          label: plain(180),
          input: plain(400),
          transformation: plain(500),
          output: plain(400),
        })
        .strict()
        .array()
        .max(12)
        .default([]),
      interpretation: plain(1000),
      // No generated executable code; only a numeric slider with linear scaling.
      whatIf: z
        .object({
          label: plain(120),
          initial: number,
          min: number,
          max: number,
          step: number,
          multiplier: number,
          unit: plain(60),
          resultUnit: plain(60),
        })
        .strict()
        .optional(),
    }).strict(),
    CommonBlock.extend({
      kind: z.literal("lab"),
      steps: plain(600).array().min(2).max(10),
      expectedObservation: plain(900),
      successCondition: plain(700),
      referenceMatrices: MatrixReferenceArtifact.optional(),
      code: z
        .object({
          language: z.enum([
            "python",
            "javascript",
            "typescript",
            "shell",
            "text",
          ]),
          source: plain(6000),
        })
        .strict()
        .optional(),
    }).strict(),
    CommonBlock.extend({
      kind: z.literal("reflection"),
      question: plain(700),
    }).strict(),
  ])
  .superRefine((block, ctx) => {
    if (block.kind !== "worked-example") return;
    if (
      block.calculations.length === 0 &&
      block.matrixCalculations.length === 0 &&
      block.reasoning.length === 0
    )
      ctx.addIssue({
        code: "custom",
        message:
          "A worked example needs scalar or matrix calculations or qualitative reasoning steps.",
      });
    if (
      block.calculations.length === 0 &&
      block.matrixCalculations.length === 0 &&
      block.assumptions.some((a) => typeof a.value === "number")
    )
      ctx.addIssue({
        code: "custom",
        message:
          "Numeric assumptions require a reproducible calculation; qualitative identifiers should be labeled text.",
      });
    if (block.whatIf && block.calculations.length === 0)
      ctx.addIssue({
        code: "custom",
        message: "Interactive numeric slider requires a worked calculation.",
      });
  });
export type LessonBlock = z.infer<typeof LessonBlock>;

export const LessonCheck = z
  .object({
    prompt: plain(1200),
    criterionIds: ids(1, 12),
    minutes: z.number().int().min(1).max(45),
    answer: plain(1600),
    gradingRubric: plain(500).array().min(1).max(8),
    sourceIds: ids(1, 12),
  })
  .strict();
export const LessonDraftContent = z
  .object({
    promise: plain(500),
    blocks: LessonBlock.array().min(3).max(9),
    check: LessonCheck,
  })
  .strict();
export type LessonDraftContent = z.infer<typeof LessonDraftContent>;
export const LessonDraft = LessonDraftContent.extend({
  revision: Id,
  session: LessonSessionBinding,
  evidence: LessonEvidence.array().min(1).max(24),
  authoringPolicy: z.literal("lesson-author-v1"),
}).strict();
export type LessonDraft = z.infer<typeof LessonDraft>;

export const LessonFinding = z
  .object({
    severity: z.enum(["blocker", "major", "minor"]),
    kind: z.enum([
      "missing-mechanism",
      "unsupported-fact",
      "wrong-level",
      "order",
      "arithmetic",
      "check-validity",
      "time",
      "preparation",
      "format",
    ]),
    criterionId: Id.nullable(),
    blockId: Id.nullable(),
    reason: plain(1000),
    repair: plain(1000),
  })
  .strict();
export type LessonFinding = z.infer<typeof LessonFinding>;
export const LessonCritique = z
  .object({
    verdict: z.enum(["pass", "revise"]),
    findings: LessonFinding.array().max(20),
    summary: plain(1200),
  })
  .strict();
export type LessonCritique = z.infer<typeof LessonCritique>;
export const LessonReview = LessonCritique.extend({
  revision: Id,
  reviewPolicy: z.literal("lesson-critic-v1"),
}).strict();
export type LessonReview = z.infer<typeof LessonReview>;
export const LessonAuthoringResult = z
  .object({
    status: z.enum(["eligible-for-owner-review", "blocked"]),
    // A malformed first or repair response is explicitly blocked, not represented by fabricated prose.
    draft: LessonDraft.nullable(),
    revisions: LessonDraft.array().max(2),
    reviews: LessonReview.array().max(2),
    findings: LessonFinding.array().max(40),
    attempts: z.number().int().min(1).max(2),
    formatCalls: z.number().int().min(0).max(2).default(0),
  })
  .strict();
export type LessonAuthoringResult = z.infer<typeof LessonAuthoringResult>;

export const LessonPublicView = z
  .object({
    revision: Id,
    session: LessonSessionBinding,
    promise: plain(500),
    blocks: LessonBlock.array().min(3).max(9),
    check: LessonCheck.pick({
      prompt: true,
      criterionIds: true,
      minutes: true,
    }),
    sources: LessonSource.array().min(1).max(24),
    status: z.enum(["eligible-for-owner-review", "approved-rich-candidate"]),
  })
  .strict();
export type LessonPublicView = z.infer<typeof LessonPublicView>;

// These are private, owner-scoped records. No question answer or source excerpt
// is exposed by the public preview contract above.
export const StoredInstructionalDraft = z
  .object({
    ownerId: Id,
    runId: Id,
    createdAt: IsoTime,
    result: LessonAuthoringResult,
  })
  .strict();
export type StoredInstructionalDraft = z.infer<typeof StoredInstructionalDraft>;

const MaterialLink = z.object({ id: Id, revision: Id }).strict();
export const InstructionalReviewRequest = z.discriminatedUnion("decision", [
  z
    .object({ runId: Id, expectedRevision: Id, decision: z.literal("reject") })
    .strict(),
  z
    .object({
      runId: Id,
      expectedRevision: Id,
      decision: z.literal("approve"),
      material: MaterialLink.optional(),
    })
    .strict(),
]);
export type InstructionalReviewRequest = z.infer<
  typeof InstructionalReviewRequest
>;
export const InstructionalOwnerReview = z
  .object({
    ownerId: Id,
    runId: Id,
    revision: Id,
    reviewedAt: IsoTime,
    disposition: z.enum([
      "rejected",
      "linked-approved-material",
      "approved-rich-candidate",
    ]),
    material: MaterialLink.optional(),
  })
  .strict()
  .refine(
    (r) =>
      (r.disposition === "linked-approved-material") ===
      (r.material !== undefined),
    "Approval must pin a current material revision",
  );
export type InstructionalOwnerReview = z.infer<typeof InstructionalOwnerReview>;
