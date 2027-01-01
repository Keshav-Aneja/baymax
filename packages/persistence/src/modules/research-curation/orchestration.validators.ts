import { z } from "zod";
import {
  ResearchCycle,
  RecordedResearchFeedback,
} from "@baymax/contracts/research-curation";
export const cycleRow = z.object({ definition: ResearchCycle });
export const feedbackRow = z.object({ definition: RecordedResearchFeedback });
