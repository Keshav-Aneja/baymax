import { z } from "zod";
import {
  LearningPlan,
  Prerequisite,
} from "@baymax/contracts/knowledge-opportunities";
const json = z.unknown();
export const planRow = z.object({ definition: json.pipe(LearningPlan) });
export const prerequisiteRow = z.object({
  definition: json.pipe(Prerequisite),
});
