import { z } from "zod";
import { RunDecision } from "@baymax/contracts/research-curation";
export const lessonDecisionRow = z
  .object({
    run_id: z.string(),
    package_id: z.string(),
    package_version: z.number().int(),
    policy_version: z.string(),
    definition: RunDecision,
  })
  .refine(
    (r) =>
      r.definition.runId === r.run_id &&
      r.definition.policyVersion === r.policy_version,
    "Lesson decision row identity mismatch",
  );
