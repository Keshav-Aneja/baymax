import { z } from "zod";
import { ExplorationHypothesis } from "@baymax/contracts/knowledge-opportunities";
const json = z.string().transform((value): unknown => JSON.parse(value));
export const hypothesisRow = z.object({
  definition: json.pipe(ExplorationHypothesis),
});
export const sourceNameRows = z.array(z.object({ name: z.string() }));
