import { z } from "zod";
import { KnowledgeOpportunity } from "@baymax/contracts/knowledge-opportunities";
const json = z.unknown();
export const opportunityRow = z.object({
  definition: json.pipe(KnowledgeOpportunity),
});
