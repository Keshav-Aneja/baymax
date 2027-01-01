import { discoveryRunRow, feedbackRow } from "./orchestration.validators.ts";
export const decodeDiscoveryRun = discoveryRunRow.transform(
  (row) => row.definition,
);
export const decodeFeedback = feedbackRow.transform((row) => row.definition);
