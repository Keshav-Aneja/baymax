import { hypothesisRow } from "./exploration.validators.ts";
export const decodeHypothesis = hypothesisRow.transform(
  (row) => row.definition,
);
