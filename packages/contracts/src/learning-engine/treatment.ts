import { z } from "zod";

/** Internal composition-root experiment selection, never an HTTP request field. */
export const LearningTreatment = z.enum([
  "legacy",
  "k-evidence",
  "r-evidence",
  "both-evidence",
  "unique-slots",
  "stable-selection",
  "phase02",
  "phase03",
]);
export type LearningTreatment = z.infer<typeof LearningTreatment>;

export function learningFeatures(treatment: LearningTreatment) {
  return {
    knowledgeEvidence: treatment !== "legacy" && treatment !== "r-evidence",
    researchEvidence: treatment !== "legacy" && treatment !== "k-evidence",
    uniqueSlots:
      treatment === "unique-slots" ||
      treatment === "phase02" ||
      treatment === "phase03",
    objectivePlans: treatment === "phase03",
    stableSelection:
      treatment === "stable-selection" ||
      treatment === "phase02" ||
      treatment === "phase03",
  };
}
export function learningPolicyVersion(treatment: LearningTreatment) {
  return treatment === "legacy" ? "pre-rank-v1" : "pre-rank-v1-" + treatment;
}
