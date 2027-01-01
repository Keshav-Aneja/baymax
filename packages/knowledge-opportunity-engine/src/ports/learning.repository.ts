import type {
  LearningPlan,
  Prerequisite,
} from "@baymax/contracts/knowledge-opportunities";
export interface LearningRepository {
  saveLearningPlan(plan: LearningPlan): Promise<LearningPlan>;
  learningPlans(userId: string): Promise<LearningPlan[]>;
  findLearningPlan(
    userId: string,
    id: string,
  ): Promise<LearningPlan | undefined>;
  prerequisites(userId: string): Promise<Prerequisite[]>;
  savePrerequisite(edge: Prerequisite): Promise<void>;
}
