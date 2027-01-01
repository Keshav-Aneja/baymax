import { z } from "zod";
import {
  ResearchBrief,
  QuestionResult,
} from "@baymax/contracts/research-curation";
export const briefRow = z.object({ definition: ResearchBrief });
export const resultRow = z.object({ definition: QuestionResult });
