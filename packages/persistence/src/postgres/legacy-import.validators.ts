import { z } from "zod";
import {
  AssessmentQuestion,
  EventInput,
  LearnerProfile,
  TopicInput,
} from "@baymax/contracts/user-preference-engine";
import {
  DiscoveryRun,
  Document,
  ExplorationHypothesis,
  IngestionRun,
  KnowledgeOpportunity,
  LearningPlan,
  OpportunityFeedback,
  Prerequisite,
  Source,
  SourceCandidate,
  SourceEvaluation,
} from "@baymax/contracts/knowledge-opportunities";

const sqlValue = z.union([z.string(), z.number().finite(), z.null()]);
export const legacyRow = z.record(z.string(), sqlValue);
export const countRow = z.object({ count: z.string().regex(/^\d+$/) });

const schemas: Readonly<Record<string, z.ZodTypeAny>> = {
  profile_versions: LearnerProfile,
  topics: TopicInput,
  evidence: EventInput,
  assessment_questions: AssessmentQuestion,
  knowledge_sources: Source,
  knowledge_runs: IngestionRun,
  knowledge_documents: Document,
  knowledge_document_versions: Document,
  knowledge_source_candidates: SourceCandidate,
  knowledge_source_evaluations: SourceEvaluation,
  knowledge_learning_plans: LearningPlan,
  knowledge_prerequisite: Prerequisite,
  knowledge_hypotheses: ExplorationHypothesis,
  knowledge_opportunity_bank: KnowledgeOpportunity,
  knowledge_discovery_runs: DiscoveryRun,
  knowledge_opportunity_feedback: OpportunityFeedback,
};

export function validateLegacyJson(table: string, value: unknown): string {
  const serialized = z.string().parse(value);
  const parsed: unknown = JSON.parse(serialized);
  const schema = schemas[table];
  if (!schema) throw new Error("No legacy JSON validator for table: " + table);
  schema.parse(parsed);
  // Preserve original historical snapshot rather than serializing new default fields.
  return serialized;
}
