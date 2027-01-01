import { z } from "zod";
import { KnowledgePackage } from "@baymax/contracts/research-curation";
export const packageRow = z.object({ definition: KnowledgePackage });
