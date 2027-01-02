import { z } from "zod";
import {
  CurriculumConfirmation,
  CurriculumDayBinding,
  CurriculumDraft,
  CurriculumRevision,
} from "@baymax/contracts/knowledge-opportunities/curriculum";

export const draftRow = z.object({ definition: CurriculumDraft });
export const revisionRow = z.object({ definition: CurriculumRevision });
export const confirmationRow = z.object({
  request: CurriculumConfirmation,
  definition: CurriculumRevision,
});
export const profileVersionRow = z.object({
  version: z.number().int().nonnegative(),
});

export const dayBindingRow = z.object({ definition: CurriculumDayBinding });
