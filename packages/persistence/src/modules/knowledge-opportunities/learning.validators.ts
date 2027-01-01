import { z } from "zod";
import {
  LearningPlan,
  Prerequisite,
} from "@baymax/contracts/knowledge-opportunities";
const json = z.string().transform((value): unknown => JSON.parse(value));
export const planRow = z.object({ definition: json.pipe(LearningPlan) });
export const prerequisiteRow = z.object({
  definition: json.pipe(Prerequisite),
});
