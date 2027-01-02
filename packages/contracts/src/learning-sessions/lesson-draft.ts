import { z } from "zod";
import { Id, IsoTime } from "../user-preference-engine/identity";
import {
  LearningEnvironmentBinding,
  LearningEnvironmentSelection,
} from "../knowledge-opportunities/curriculum";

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
  .object({ id: Id, description: plain(2000) })
  .strict();
export const LessonSessionBinding = z
  .object({
    curriculumId: Id,
    curriculumRevision: Id,
    environmentId: Id.optional(),
    environmentRevision: Id.optional(),
    objectiveId: Id,
    objectiveRevision: Id,
    title: plain(200),
    ordinal: z.number().int().min(1).max(7).optional(),
    unitId: Id.optional(),
    unitRevision: Id.optional(),
    unitOrdinal: z.number().int().min(1).max(6).optional(),
    unitKind: z.enum(["concept", "review", "practice", "check"]).optional(),
    parentCriterionIds: ids(1, 12).optional(),
    prerequisiteUnitIds: ids(0, 5).optional(),
    minutes: z.number().int().min(5).max(180),
    criteria: InstructionCriterion.array().min(1).max(12),
    preparation: plain(300).array().max(12),
  })
  .strict()
  .refine(
    ({ criteria }) =>
      criteria.length === new Set(criteria.map(({ id }) => id)).size,
    "Duplicate criteria",
  )
  .superRefine((value, ctx) => {
    if (
      (value.environmentId === undefined) !==
      (value.environmentRevision === undefined)
    )
      ctx.addIssue({
        code: "custom",
        message: "Complete exact learning environment identity required.",
      });
    const unitFields = [
      value.unitId,
      value.unitRevision,
      value.unitOrdinal,
      value.unitKind,
      value.parentCriterionIds,
      value.prerequisiteUnitIds,
    ];
    if (
      unitFields.some((field) => field !== undefined) &&
      (unitFields.some((field) => field === undefined) ||
        !value.ordinal ||
        value.minutes < 5 ||
        value.minutes > 45)
    )
      ctx.addIssue({
        code: "custom",
        message:
          "Complete exact compact unit binding and 5–45-minute budget required.",
      });
  });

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
// Minimal owner-reported context needed by the author. No raw setup notes
// or unrelated private constraints are automatically forwarded to the model.
export const InstructionalEnvironmentContext = LearningEnvironmentBinding.pick({
  id: true,
  revisionId: true,
  authority: true,
})
  .extend({
    selection: LearningEnvironmentSelection.pick({
      tool: true,
      runtime: true,
      artifactId: true,
      artifactVersion: true,
    })
      .extend({
        // Composition root supplies only task-relevant, non-sensitive constraints.
        constraints: plain(300).array().max(12).optional(),
        setupStatus: z.enum(["planned", "observed-ready", "observed-blocked"]),
      })
      .strict(),
  })
  .strict();
export type InstructionalEnvironmentContext = z.infer<
  typeof InstructionalEnvironmentContext
>;
export const LessonAuthoringInput = z
  .object({
    goal: plain(1600),
    learnerContext: plain(4000),
    session: LessonSessionBinding,
    environment: InstructionalEnvironmentContext.optional(),
    evidence: LessonEvidence.array().min(1).max(24),
  })
  .strict()
  .refine(
    ({ evidence }) =>
      evidence.length === new Set(evidence.map(({ id }) => id)).size,
    "Duplicate source identifiers",
  )
  .refine(
    ({ session, environment }) =>
      session.environmentId === environment?.id &&
      session.environmentRevision === environment?.revisionId,
    "Authoring environment must match the exact bound owner-reported identity.",
  )
  .refine(
    ({ evidence }) =>
      evidence.reduce((total, source) => total + source.excerpt.length, 0) <=
      40000,
    "Source packet too large",
  );
export type LessonAuthoringInput = z.infer<typeof LessonAuthoringInput>;
// Additive unit-set authoring. An existing full-day draft is not a unit and
// cannot accidentally satisfy a day composed of separately bound units.
export const LessonDayUnitAuthoringInput = z
  .object({
    day: LessonSessionBinding,
    units: LessonAuthoringInput.array().min(3).max(6),
  })
  .strict()
  .superRefine(({ day, units }, ctx) => {
    const issue = (message: string) =>
      ctx.addIssue({ code: "custom", message });
    if (day.unitId || !day.ordinal)
      issue("Day binding must be the exact non-unit day.");
    const parents = new Set(day.criteria.map((c) => c.id));
    const covered = new Set<string>();
    const unitIds = new Set<string>();
    const revisions = new Set<string>();
    const criteria = new Set<string>();
    let minutes = 0;
    for (const [i, { session, goal, learnerContext }] of units.entries()) {
      if (
        !session.unitId ||
        !session.unitRevision ||
        !session.parentCriterionIds ||
        session.unitOrdinal !== i + 1 ||
        session.curriculumId !== day.curriculumId ||
        session.curriculumRevision !== day.curriculumRevision ||
        session.environmentId !== day.environmentId ||
        session.environmentRevision !== day.environmentRevision ||
        session.objectiveId !== day.objectiveId ||
        session.objectiveRevision !== day.objectiveRevision ||
        session.ordinal !== day.ordinal
      )
        issue(
          "Every unit must match the exact day/objective and contiguous ordinal.",
        );
      if (day.minutes >= 90 && session.minutes < 25)
        issue("Long-day units require 25–45 minutes each.");
      if ((session.prerequisiteUnitIds ?? []).some((id) => !unitIds.has(id)))
        issue(
          "Prerequisites must refer only to earlier units in the same confirmed day.",
        );
      if (session.unitId && unitIds.has(session.unitId))
        issue("Duplicate unit identity.");
      if (session.unitRevision && revisions.has(session.unitRevision))
        issue("Duplicate unit revision.");
      if (session.unitId) unitIds.add(session.unitId);
      if (session.unitRevision) revisions.add(session.unitRevision);
      for (const criterion of session.criteria) {
        if (criteria.has(criterion.id) || parents.has(criterion.id))
          issue("Unit criteria must be distinct stable subcriteria.");
        criteria.add(criterion.id);
      }
      for (const id of session.parentCriterionIds ?? []) {
        if (!parents.has(id)) issue("Unit references a non-day criterion.");
        covered.add(id);
      }
      if (
        goal !== units[0]?.goal ||
        learnerContext !== units[0]?.learnerContext
      )
        issue("Unit-set shares one goal and learner context.");
      minutes += session.minutes;
    }
    const final = units.at(-1)?.session;
    if (
      final?.unitKind !== "check" ||
      [...parents].some((id) => !final.parentCriterionIds?.includes(id))
    )
      issue(
        "Final unit must be the day transfer check covering every parent criterion.",
      );
    if (
      !units.some(
        ({ session }) =>
          session.unitKind === "concept" || session.unitKind === "review",
      ) ||
      !units.some(({ session }) => session.unitKind === "practice")
    )
      issue(
        "Unit set requires conceptual instruction or review, and practice.",
      );
    if (minutes !== day.minutes)
      issue("Unit minutes must equal the exact confirmed day budget.");
    if ([...parents].some((id) => !covered.has(id)))
      issue("Unit set must cover every parent day criterion.");
  });
export type LessonDayUnitAuthoringInput = z.infer<
  typeof LessonDayUnitAuthoringInput
>;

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
      operation: z.literal("add"),
      left: numericMatrix,
      right: numericMatrix,
      result: numericMatrix,
    })
    .strict(),
  matrixCommon
    .extend({
      operation: z.literal("add-row-bias"),
      matrix: numericMatrix,
      bias: number.array().min(1).max(8),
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
      activityMode: z
        .enum(["worksheet", "diagnostic", "execute-or-observe"])
        .optional(),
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
  authoringPolicy: z.enum(["lesson-author-v1", "lesson-author-v2"]),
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
// Technical review is independent of pedagogic critique. Exact excerpt
// quotes are private evidence records and must bind to the authorized packet.
export const TechnicalEvidenceQuote = z
  .object({
    sourceId: Id,
    excerpt: z.string().min(1).max(400),
  })
  .strict();
const TechnicalClaim = z
  .object({
    claim: plain(700),
    evidence: TechnicalEvidenceQuote.array().min(1).max(3),
  })
  .strict();
export const LessonTechnicalFinding = LessonFinding.extend({
  claim: plain(700),
  verification: z.enum(["contradicted", "unverified", "inconsistent"]),
  evidence: TechnicalEvidenceQuote.array().max(3),
})
  .strict()
  .refine(
    (finding) =>
      finding.verification !== "contradicted" || finding.evidence.length > 0,
    "Contradicted claims require exact source evidence.",
  );
export const TechnicalAuditField = z.enum([
  "promise",
  "titleBody",
  "steps",
  "assumptions",
  "calculations",
  "matrixCalculations",
  "reasoning",
  "interpretation",
  "whatIf",
  "labSteps",
  "code",
  "expectedObservation",
  "successCondition",
  "referenceMatrices",
  "reflectionQuestion",
  "checkPrompt",
  "checkAnswer",
  "checkRubric",
]);
export const TechnicalAuditCoverage = z
  .object({
    blockId: Id,
    field: TechnicalAuditField,
    classification: z.enum([
      "verified",
      "unknown",
      "contradicted",
      "illustrative",
      "non-claim",
    ]),
    note: plain(400),
    evidence: TechnicalEvidenceQuote.array().max(2),
  })
  .strict();
export type TechnicalAuditField = z.infer<typeof TechnicalAuditField>;
export type TechnicalAuditCoverage = z.infer<typeof TechnicalAuditCoverage>;
export const LessonTechnicalCritique = z
  .object({
    verdict: z.enum(["pass", "revise"]),
    findings: LessonTechnicalFinding.array().max(20),
    verifiedClaims: TechnicalClaim.array().max(12),
    coverage: TechnicalAuditCoverage.array().max(64).default([]),
    summary: plain(1200),
  })
  .strict();
export type LessonTechnicalCritique = z.infer<typeof LessonTechnicalCritique>;
export const LessonTechnicalReview = LessonTechnicalCritique.extend({
  revision: Id,
  reviewPolicy: z.literal("lesson-technical-v1"),
  validationFindings: LessonFinding.array().max(20),
}).strict();
export type LessonTechnicalReview = z.infer<typeof LessonTechnicalReview>;
export const LessonAuthoringResult = z
  .object({
    status: z.enum(["eligible-for-owner-review", "blocked"]),
    // A malformed first or repair response is explicitly blocked, not represented by fabricated prose.
    draft: LessonDraft.nullable(),
    revisions: LessonDraft.array().max(2),
    reviews: LessonReview.array().max(2),
    technicalPolicy: z.literal("lesson-technical-v1").optional(),
    technicalReviews: LessonTechnicalReview.array().max(2).default([]),
    findings: LessonFinding.array().max(40),
    attempts: z.number().int().min(1).max(2),
    formatCalls: z.number().int().min(0).max(2).default(0),
  })
  .strict();
export type LessonAuthoringResult = z.infer<typeof LessonAuthoringResult>;
export const LessonDayUnitAuthoringResult = z
  .object({
    status: z.enum(["unit-set-eligible-for-owner-review", "blocked"]),
    day: LessonSessionBinding,
    units: z
      .object({
        binding: LessonSessionBinding,
        result: LessonAuthoringResult,
      })
      .strict()
      .array()
      .min(3)
      .max(6),
  })
  .strict();
export type LessonDayUnitAuthoringResult = z.infer<
  typeof LessonDayUnitAuthoringResult
>;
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
