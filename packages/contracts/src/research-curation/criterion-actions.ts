import { z } from "zod";
import { Id } from "../user-preference-engine/identity";
import { InvestigatedVersion } from "./investigated-version";
import { ObservationLocalRepair } from "./observation-repair";
const state = z.enum(["missing", "uncertain", "supported", "conflicted"]);
export const CriterionAction = z
  .object({
    gapId: Id,
    ordinal: z.number().int().min(1).max(40),
    groupId: Id,
    planVersion: Id,
    criterionId: Id,
    actionKey: Id,
    strategy: z.enum(["primary", "alternate", "observation"]),
    observation: ObservationLocalRepair.optional(),
    query: z.string().trim().min(1).max(300),
    visitedVersions: InvestigatedVersion.array().max(1000),
    before: state,
    after: state.optional(),
    chargedUnits: z.number().int().min(0).max(200),
    gain: z.union([z.literal(0), z.literal(1)]),
    stopDetail: z.string().max(160).optional(),
    status: z.enum(["reserved", "settled"]),
  })
  .strict()
  .superRefine((x, ctx) => {
    const keys = x.visitedVersions.map(
      (v) => v.documentId + ":" + v.documentVersion,
    );
    if (
      new Set(keys).size !== keys.length ||
      (x.strategy === "observation") !== (x.observation !== undefined) ||
      (x.observation !== undefined &&
        (x.observation.actionKey !== x.actionKey ||
          x.observation.objectiveRevision !== x.planVersion ||
          x.observation.criterionId !== x.criterionId ||
          (x.observation.kind === "local-query" &&
            x.observation.query !== x.query))) ||
      x.before === "supported" ||
      (x.status === "reserved" &&
        (x.after !== undefined || x.chargedUnits !== 0 || x.gain !== 0)) ||
      (x.status === "settled" &&
        (!x.after ||
          x.gain !==
            Number(
              x.after === "supported" &&
                x.stopDetail !== "criterion-already-supported",
            )))
    )
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Invalid criterion action transition",
      });
  });
export type CriterionAction = z.infer<typeof CriterionAction>;
