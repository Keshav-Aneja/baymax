import { z } from "zod";
import { Id } from "@baymax/contracts/user-preference-engine/identity";
export const CurriculumProgressionParams = z.object({ id: Id }).strict();
export const ProgressionApplyParams = z
  .object({ id: Id, decisionId: Id })
  .strict();
export const CurriculumAttemptParams = z.object({ id: Id }).strict();
