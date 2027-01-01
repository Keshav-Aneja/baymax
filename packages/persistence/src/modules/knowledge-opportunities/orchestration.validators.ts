import { z } from "zod";
import {
  DiscoveryRun,
  OpportunityFeedback,
} from "@baymax/contracts/knowledge-opportunities";
const json = z.unknown();
export const discoveryRunRow = z.object({
  definition: json.pipe(DiscoveryRun),
});
export const feedbackRow = z.object({
  definition: json.pipe(OpportunityFeedback),
});
