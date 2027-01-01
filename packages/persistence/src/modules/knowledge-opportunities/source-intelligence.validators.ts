import { z } from "zod";
import {
  SourceCandidate,
  SourceEvaluation,
} from "@baymax/contracts/knowledge-opportunities";
const row = z.object({ definition: z.string() });
export const candidateRow = row.transform((value) =>
  SourceCandidate.parse(JSON.parse(value.definition) as unknown),
);
export const evaluationRow = row.transform((value) =>
  SourceEvaluation.parse(JSON.parse(value.definition) as unknown),
);
