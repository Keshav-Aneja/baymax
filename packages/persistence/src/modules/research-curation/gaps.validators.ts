import { z } from "zod";
import { GapReport, ResearchGap } from "@baymax/contracts/research-curation";
export const gapRow = z.object({ definition: ResearchGap });
export const reportRow = z.object({
  definition: GapReport.omit({ gaps: true }),
});
