import { planRow, prerequisiteRow } from "./learning.validators.ts";
export const decodePlan = planRow.transform((row) => row.definition);
export const decodePrerequisite = prerequisiteRow.transform(
  (row) => row.definition,
);
