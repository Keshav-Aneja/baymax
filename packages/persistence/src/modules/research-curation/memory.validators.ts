import { z } from "zod";
import {
  ResearchMemoryEntry,
  PackageFreshness,
} from "@baymax/contracts/research-curation";
export const memoryRow = z.object({ definition: ResearchMemoryEntry });
export const freshnessRow = z.object({ definition: PackageFreshness });
