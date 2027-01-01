import type {
  LearningPlan,
  ObjectivePlan,
  Prerequisite,
} from "@baymax/contracts/knowledge-opportunities";
export interface LearningRepository {
  saveLearningPlan(plan: LearningPlan): Promise<LearningPlan>;
  saveObjectivePlan(
    userId: string,
    learningPlanId: string,
    plan: ObjectivePlan,
  ): Promise<ObjectivePlan>;
  objectivePlans(
    userId: string,
    intentIds: readonly string[],
  ): Promise<ObjectivePlan[]>;
  objectivePlanByVersion(
    userId: string,
    planVersion: string,
  ): Promise<ObjectivePlan | undefined>;
  learningPlans(userId: string): Promise<LearningPlan[]>;
  findLearningPlan(
    userId: string,
    id: string,
  ): Promise<LearningPlan | undefined>;
  prerequisites(userId: string): Promise<Prerequisite[]>;
  savePrerequisite(edge: Prerequisite): Promise<void>;
}
