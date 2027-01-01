import { z } from "zod";
import { ExplorationHypothesis } from "@baymax/contracts/knowledge-opportunities";
const json = z.unknown();
export const hypothesisRow = z.object({
  definition: json.pipe(ExplorationHypothesis),
});
export const sourceNameRows = z.array(z.object({ name: z.string() }));
