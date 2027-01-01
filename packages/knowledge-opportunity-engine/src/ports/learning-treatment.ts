import { Context } from "effect";
import type { LearningTreatment } from "@baymax/contracts/learning-engine/treatment";

export class KnowledgeLearningTreatment extends Context.Tag(
  "@baymax/KnowledgeLearningTreatment",
)<KnowledgeLearningTreatment, LearningTreatment>() {}
