import { z } from "zod";
import { contractVersion, CanonicalId, Id } from "./identity";
import { TopicInput } from "./topics";
import { LearnerProfile, Preference } from "./profile";
import { Goal, SourcePreference, ContentPreferences } from "./preferences";
import { BehaviourSignal } from "./behaviour";
import { KnowledgeState, KnowledgeGap } from "./knowledge";
import { ContextEntry } from "./temporal";
import { ExplorationCandidate, ExplorationBudget } from "./exploration";
import { ReviewConflict } from "./consolidation";
export const LearnerContext = z.object({
  contractVersion: z.literal(contractVersion),
  profile: LearnerProfile,
  topics: z.array(TopicInput),
  evidenceIds: z.array(Id),
  effective: z.object({
    interests: z.array(Preference),
    exclusions: z.array(CanonicalId),
    goals: z.array(Goal),
    sources: z.array(SourcePreference),
    content: ContentPreferences,
    behaviour: z.array(BehaviourSignal),
    knowledge: z.array(KnowledgeState),
    knowledgeGaps: z.array(KnowledgeGap),
    context: z.array(ContextEntry),
    focusPriorities: z.array(CanonicalId),
    learningBudgetMinutes: z.number().int().positive().nullable(),
    exploration: z.array(ExplorationCandidate),
    explorationBudget: ExplorationBudget,
  }),
});
export type LearnerContext = z.infer<typeof LearnerContext>;
export const CompactContext = z.object({
  contractVersion: z.literal(contractVersion),
  profileVersion: z.number().int().nonnegative(),
  summary: z.string(),
  exclusions: z.array(CanonicalId),
  excludedSources: z.array(SourcePreference),
  interests: z.array(Preference),
  goals: z.array(Goal),
  sources: z.array(SourcePreference),
  content: ContentPreferences,
  knowledge: z.array(KnowledgeState),
  knowledgeGaps: z.array(KnowledgeGap),
  context: z.array(ContextEntry),
  focusPriorities: z.array(CanonicalId),
  learningBudgetMinutes: z.number().int().positive().nullable(),
  exploration: z.array(ExplorationCandidate),
  explorationBudget: ExplorationBudget,
  behaviour: z.array(BehaviourSignal),
  conflicts: z.array(ReviewConflict),
  restrictedTopicIds: z.array(CanonicalId),
  restrictedTopics: z.array(TopicInput),
  truncated: z.array(z.string()),
  topics: z.array(TopicInput),
  evidenceIds: z.array(Id),
});
export type CompactContext = z.infer<typeof CompactContext>;
export interface ContextBuilder {
  build(userId: string, version?: number): LearnerContext;
}
