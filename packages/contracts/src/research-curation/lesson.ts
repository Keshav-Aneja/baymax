import { z } from "zod";
import { Id, IsoTime } from "../user-preference-engine/identity";
import { Depth } from "../user-preference-engine/preferences";
import { Coverage, CriterionLink, GapReason } from "./coverage";
import { InvestigatedVersion } from "./investigated-version";

const ids = (min: number, max: number) =>
  Id.array()
    .min(min)
    .max(max)
    .refine((v) => new Set(v).size === v.length, "Duplicate IDs");
const text = (max: number) => z.string().trim().min(1).max(max);
export const Fit = z
  .object({
    atomId: Id,
    level: Depth.or(z.literal("unknown")),
    basis: z.enum(["reviewed", "rule", "unknown"]),
    requiredConceptIds: ids(0, 50),
    unexplainedTerms: text(160).array().max(50),
    reasons: ids(0, 20),
  })
  .strict();
export type Fit = z.infer<typeof Fit>;
export const CheckBinding = z
  .object({
    questionId: Id,
    conceptId: Id,
    criterionIds: ids(1, 32),
    reviewVersion: Id,
    answerClaimIds: ids(1, 50),
  })
  .strict();
export type CheckBinding = z.infer<typeof CheckBinding>;
export const Unit = z
  .object({
    id: Id,
    runId: Id,
    outcome: text(500),
    facetIds: ids(1, 8),
    atomIds: ids(1, 50),
    links: CriterionLink.array().min(1).max(100),
    fits: Fit.array().min(1).max(50),
    afterUnitIds: ids(0, 19),
    check: CheckBinding,
    minutes: z.number().int().min(1).max(180),
    contentRevision: Id,
  })
  .strict()
  .superRefine((u, ctx) => {
    const fail = (message: string) =>
      ctx.addIssue({ code: z.ZodIssueCode.custom, message });
    if (
      u.afterUnitIds.includes(u.id) ||
      new Set(u.fits.map((f) => f.atomId)).size !== u.fits.length ||
      u.fits.length !== u.atomIds.length ||
      u.fits.some((f) => !u.atomIds.includes(f.atomId))
    )
      fail("Unit dependency or fit membership is invalid");
    if (
      u.links.some((l) => !u.atomIds.includes(l.atomId)) ||
      u.check.criterionIds.some(
        (id) => !u.links.some((l) => l.criterionId === id),
      ) ||
      u.check.answerClaimIds.some(
        (id) => !u.links.some((l) => l.claimId === id),
      )
    )
      fail("Check and evidence must bind to unit atoms and criteria");
  });
export type Unit = z.infer<typeof Unit>;
export const LessonAction = z.enum([
  "clarify",
  "learn-prerequisite",
  "seek-evidence",
  "review-conflict",
  "shorten-session",
  "schedule-next",
  "replan",
  "choose-another",
]);
export type LessonAction = z.infer<typeof LessonAction>;
export const LessonGap = z
  .object({
    facetId: Id,
    criterionIds: ids(0, 32),
    reason: GapReason,
    nextAction: LessonAction,
  })
  .strict();
export type LessonGap = z.infer<typeof LessonGap>;
export const LessonVerdict = z.discriminatedUnion("status", [
  z
    .object({
      status: z.literal("ready"),
      unitIds: ids(1, 20),
      coveredFacetIds: ids(1, 8),
    })
    .strict(),
  z
    .object({
      status: z.literal("partial"),
      unitIds: ids(1, 20),
      narrowerOutcome: text(500),
      gaps: LessonGap.array().min(1).max(32),
    })
    .strict(),
  z
    .object({
      status: z.literal("blocked"),
      gaps: LessonGap.array().max(32),
      reason: GapReason,
      nextAction: LessonAction,
    })
    .strict(),
]);
export type LessonVerdict = z.infer<typeof LessonVerdict>;
export const RunDecision = z
  .object({
    runId: Id,
    planVersion: Id,
    policyVersion: Id,
    research: Coverage,
    delivery: Coverage,
    units: Unit.array().max(20),
    verdict: LessonVerdict,
  })
  .strict()
  .superRefine((d, ctx) => {
    const fail = (message: string) =>
      ctx.addIssue({ code: z.ZodIssueCode.custom, message });
    if (
      d.research.planVersion !== d.planVersion ||
      d.delivery.planVersion !== d.planVersion ||
      d.research.stage !== "research" ||
      d.delivery.stage !== "delivery"
    )
      fail("Coverage version or stage mismatch");
    const unitIds = new Set<string>(),
      atoms = new Set<string>();
    for (const unit of d.units) {
      if (
        unit.runId !== d.runId ||
        unitIds.has(unit.id) ||
        unit.afterUnitIds.some((id) => !unitIds.has(id)) ||
        unit.atomIds.some((id) => atoms.has(id))
      )
        fail("Unit scope, duplicate atom, or dependency order invalid");
      unitIds.add(unit.id);
      for (const atom of unit.atomIds) atoms.add(atom);
    }
    if (d.verdict.status === "blocked" && d.units.length)
      fail("Blocked result must not have units");
    if (
      d.verdict.status !== "blocked" &&
      (unitIds.size !== d.verdict.unitIds.length ||
        d.verdict.unitIds.some((id) => !unitIds.has(id)))
    )
      fail("Verdict must enumerate all selected units");
    if (
      d.verdict.status === "ready" &&
      d.verdict.coveredFacetIds.some(
        (id) =>
          !d.delivery.facets.some(
            (f) => f.facetId === id && f.state === "supported",
          ),
      )
    )
      fail("Ready requires actual covered facets");
  });
export type RunDecision = z.infer<typeof RunDecision>;

/** Immutable, owner-approved private material returned by the read port.
 * Neither the public handoff nor the model receives check answer bindings. */
export const ReviewedTeachingMaterial = z
  .object({
    id: Id,
    ownerId: Id,
    runId: Id,
    planVersion: Id,
    contentRevision: Id,
    outcome: text(500),
    facetIds: ids(1, 8),
    atomIds: ids(1, 50),
    links: CriterionLink.array().min(1).max(100),
    sourceVersions: InvestigatedVersion.array().min(1).max(100),
    afterMaterialIds: ids(0, 19),
    level: Depth.or(z.literal("unknown")),
    requiredConceptIds: ids(0, 50),
    unexplainedTerms: text(160).array().max(50),
    body: text(8000),
    statementBindings: z
      .object({
        field: z.enum(["body", "workedExample", "answerExplanation"]),
        text: text(1200),
        claimIds: ids(1, 50),
      })
      .strict()
      .array()
      .min(1)
      .max(100),
    workedExample: text(8000).optional(),
    checkPrompt: text(1000),
    answerExplanation: text(4000),
    interactionRequired: z.boolean().default(false),
    check: CheckBinding,
  })
  .strict()
  .superRefine((m, ctx) => {
    if (
      new Set(
        m.sourceVersions.map((v) => v.documentId + ":" + v.documentVersion),
      ).size !== m.sourceVersions.length ||
      m.afterMaterialIds.includes(m.id)
    )
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Material source or dependency identity invalid",
      });
  });
export type ReviewedTeachingMaterial = z.infer<typeof ReviewedTeachingMaterial>;
const PublicUnit = z
  .object({
    id: Id,
    runId: Id,
    contentRevision: Id,
    questionId: Id,
    facetIds: ids(1, 8),
    minutes: z.number().int().positive(),
  })
  .strict();
const publicBase = {
  contractVersion: z.literal(2),
  runId: Id,
  checkedAt: IsoTime,
  sessionRuns: z
    .object({ runId: Id, status: z.enum(["ready", "partial", "blocked"]) })
    .strict()
    .array()
    .min(1)
    .max(20),
  gaps: LessonGap.array().max(32),
  parentRemainder: z
    .object({ facetIds: ids(0, 8), pendingClauseIds: ids(0, 16) })
    .strict(),
};
export const LessonHandoff = z.discriminatedUnion("status", [
  z
    .object({
      ...publicBase,
      status: z.literal("ready"),
      units: PublicUnit.array().min(1).max(20),
    })
    .strict(),
  z
    .object({
      ...publicBase,
      status: z.literal("partial"),
      units: PublicUnit.array().min(1).max(20),
      narrowerOutcome: text(500),
    })
    .strict(),
  z
    .object({
      ...publicBase,
      status: z.literal("blocked"),
      reason: GapReason,
      nextAction: LessonAction,
    })
    .strict(),
]);
export type LessonHandoff = z.infer<typeof LessonHandoff>;
