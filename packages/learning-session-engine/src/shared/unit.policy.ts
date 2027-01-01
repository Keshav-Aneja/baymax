import type {
  AssessmentQuestion,
  LearnerContext,
  PublicAssessmentQuestion,
} from "@baymax/contracts/user-preference-engine";
import type {
  Document,
  ObjectivePlan,
} from "@baymax/contracts/knowledge-opportunities";
import type { LessonGap } from "@baymax/contracts/research-curation";
import type {
  StoredMaterial,
  SupportRef,
  SessionView,
} from "@baymax/contracts/learning-sessions";
export type SupportCheck = {
  ref: SupportRef;
  document: Document;
  rule: boolean;
  reviewedEligible: boolean;
};
export type MaterialInspection = {
  context: LearnerContext;
  plan: ObjectivePlan;
  question: AssessmentQuestion;
  supports: readonly SupportCheck[];
};
export type ReviewedMaterialView = {
  stored: StoredMaterial;
  inspection: MaterialInspection;
};
export type ValidatedUnit = {
  runId: string;
  unitId: string;
  profileVersion: number;
  remainingFacetIds: string[];
  contentRevision: string;
  outcome: string;
  scope: "ready" | "partial";
  omissions: LessonGap[];
  minutes: number;
  material: StoredMaterial;
  blocks: SessionView["blocks"];
  question: PublicAssessmentQuestion;
  criterionIds: string[];
  createdAt: string;
  goalTopicIds: string[];
  origin: "learning_plan" | "source_discovery" | "exploration" | "user_import";
};
