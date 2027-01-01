import { z } from "zod";
import { KnowledgeOpportunity } from "@baymax/contracts/knowledge-opportunities";
const json = z.string().transform((value): unknown => JSON.parse(value));
export const opportunityRow = z.object({
  definition: json.pipe(KnowledgeOpportunity),
});
