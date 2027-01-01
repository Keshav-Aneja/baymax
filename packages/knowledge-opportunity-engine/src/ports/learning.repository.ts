import type {
  LearningPlan,
  Prerequisite,
} from "@baymax/contracts/knowledge-opportunities";
export interface LearningRepository {
  saveLearningPlan(plan: LearningPlan): LearningPlan;
  learningPlans(userId: string): LearningPlan[];
  findLearningPlan(userId: string, id: string): LearningPlan | undefined;
  prerequisites(userId: string): Prerequisite[];
  savePrerequisite(edge: Prerequisite): void;
}
