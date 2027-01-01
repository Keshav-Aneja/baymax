import { Context } from "effect";
import type { LearningTreatment } from "@baymax/contracts/learning-engine/treatment";

export class ResearchLearningTreatment extends Context.Tag(
  "@baymax/ResearchLearningTreatment",
)<ResearchLearningTreatment, LearningTreatment>() {}
