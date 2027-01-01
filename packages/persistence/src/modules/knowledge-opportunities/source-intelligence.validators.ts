import { z } from "zod";
import {
  SourceCandidate,
  SourceEvaluation,
} from "@baymax/contracts/knowledge-opportunities";
const row = z.object({ definition: z.unknown() });
export const candidateRow = row.transform((value) =>
  SourceCandidate.parse(value.definition),
);
export const evaluationRow = row.transform((value) =>
  SourceEvaluation.parse(value.definition),
);
