import { opportunityRow } from "./opportunities.validators.ts";
export const decodeOpportunity = opportunityRow.transform(
  (row) => row.definition,
);
