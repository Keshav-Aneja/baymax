import { z } from "zod";
import { Id, IsoTime } from "../user-preference-engine/identity";
import { Document, CandidateDocument } from "../knowledge-opportunities";
import { ResearchBudget, ResearchDepth } from "./ranking";
import { ResearchRun } from "./runs";

export const ResearchQuestion = z.object({
  id: Id,
  question: z.string().trim().min(1).max(500),
  query: z.string().trim().min(1).max(300),
  dependsOn: Id.array().max(8),
});
export type ResearchQuestion = z.infer<typeof ResearchQuestion>;
export const ResearchPlan = z.object({
  questions: ResearchQuestion.array().min(1).max(8),
  completionCriteria: z.array(z.string().min(1).max(500)).min(1).max(8),
});
export type ResearchPlan = z.infer<typeof ResearchPlan>;
export const ResearchBrief = z.object({
  userId: Id,
  runId: Id,
  opportunityId: Id,
  profileVersion: z.number().int().nonnegative(),
  objective: z.string().min(1).max(1500),
  knownConceptIds: Id.array(),
  targetConceptIds: Id.array(),
  preferredSourceTypes: z.array(z.string()),
  depth: ResearchDepth,
  budget: ResearchBudget,
  plan: ResearchPlan,
  planner: z.enum(["deterministic", "model", "fallback"]),
  createdAt: IsoTime,
});
export type ResearchBrief = z.infer<typeof ResearchBrief>;
export const RetrievedDocument = z.object({
  document: Document,
  sourceIds: CandidateDocument.shape.sourceIds,
  score: z.number().min(0).max(1),
  reusedMemoryId: Id.optional(),
});
export type RetrievedDocument = z.infer<typeof RetrievedDocument>;
export const QuestionResult = z.object({
  userId: Id,
  runId: Id,
  questionId: Id,
  status: z.enum(["investigating", "retrieved", "unresolved", "failed"]),
  documentLimit: z.number().int().min(0).max(200),
  documents: RetrievedDocument.array(),
  reason: z.string().max(200).optional(),
  updatedAt: IsoTime,
});
export type QuestionResult = z.infer<typeof QuestionResult>;
export const InvestigationRequest = z
  .object({ useModel: z.boolean().default(false) })
  .strict();
export type InvestigationRequest = z.infer<typeof InvestigationRequest>;
export const Investigation = z.object({
  run: ResearchRun,
  brief: ResearchBrief.optional(),
  results: QuestionResult.array(),
});
export type Investigation = z.infer<typeof Investigation>;
