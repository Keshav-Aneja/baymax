import { z } from 'zod';

import { Change, PreferenceValue, PreferenceStatus, Priority, LearningMode, Goal, SourcePreference, ContentPreferences } from './preferences';
export * from './preferences';
import { InteractionAction, InteractionMetadata, BehaviourDimension, BehaviourSignal, BehaviourCorrection } from './behaviour';
export * from './behaviour';
import { KnowledgeState, KnowledgeGap } from './knowledge';
export * from './knowledge';
import { ContextEntry, ContextSetting } from './temporal';
export * from './temporal';
import { ExplorationFeedback, ExplorationHistory, ExplorationLink, ExplorationBudget, ExplorationCandidate } from './exploration';
export * from './exploration';
import { ConsolidationReport, ReviewConflict } from './consolidation';
export * from './consolidation';
export const contractVersion = 7 as const;
export const Id = z.string().min(1).max(120).regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/);
export const CanonicalId = z.string().min(1).max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const IsoTime = z.string().datetime({offset:true});
const Text = z.string().trim().min(1).max(1000);
const originFields = {id:Id, occurredAt:IsoTime};
export const TopicInput = z.object({id:CanonicalId,kind:z.enum(['topic','concept']),label:Text,aliases:z.array(Text).max(30).default([]),parentId:CanonicalId.optional()}).strict();
export type Topic = z.infer<typeof TopicInput>;

export const EventInput = z.discriminatedUnion('type',[
  z.object({...originFields,type:z.literal('profile.consolidate'),mode:z.enum(['manual','scheduled'])}).strict(),
  z.object({...originFields,type:z.literal('exploration.budget'),percent:z.number().int().min(0).max(40),editionSize:z.number().int().min(1).max(50)}).strict(),
  z.object({...originFields,type:z.literal('exploration.linked'),fromTopicId:CanonicalId,toTopicId:CanonicalId,reason:z.string().trim().min(1).max(300)}).strict(),
  z.object({...originFields,type:z.literal('exploration.feedback'),topicId:CanonicalId,rating:ExplorationFeedback}).strict(),
  z.object({...originFields,type:z.literal('exploration.refresh')}).strict(),
  z.object({...originFields,type:z.literal('context.set'),setting:ContextSetting}).strict(),
  z.object({...originFields,type:z.literal('context.cleared'),key:Id}).strict(),
  z.object({...originFields,type:z.literal('assessment.answered'),questionId:Id,choiceIndex:z.number().int().min(0).max(5)}).strict(),
  z.object({...originFields,type:z.literal('interaction.observed'),topicId:CanonicalId,contentId:Id,action:InteractionAction,metadata:InteractionMetadata.default({})}).strict(),
  z.object({...originFields,type:z.literal('behaviour.corrected'),dimension:BehaviourDimension,key:z.string().min(1).max(220),ignored:z.boolean()}).strict(),
  z.object({...originFields,type:z.literal('preferences.reviewed'),expectedVersion:z.number().int().nonnegative(),sourceText:z.string().max(4000).optional(),changes:z.array(Change).min(1).max(30)}).strict(),
  z.object({...originFields,type:z.literal('preference.declared'),topicId:CanonicalId,value:PreferenceValue}).strict(),
  z.object({...originFields,type:z.literal('preference.inferred'),topicId:CanonicalId,value:PreferenceValue,confidence:z.number().min(0).max(1),evidenceIds:z.array(Id).min(1).max(50)}).strict(),
  z.object({...originFields,type:z.literal('reading.recorded'),topicId:CanonicalId,contentId:Id,action:z.enum(['opened','completed','saved','skipped'])}).strict(),
  z.object({...originFields,type:z.literal('feedback.recorded'),topicId:CanonicalId,contentId:Id,rating:z.enum(['useful','not-useful','too-basic','too-advanced'])}).strict(),
  z.object({...originFields,type:z.literal('assessment.recorded'),topicId:CanonicalId,assessmentId:Id,score:z.number().min(0).max(1)}).strict(),
]);
export type IntelligenceEvent = z.infer<typeof EventInput>;
export type Actor = 'user'|'agent'|'system';
export const Preference = z.object({topicId:CanonicalId,value:PreferenceValue,origin:z.enum(['explicit','inferred']),confidence:z.number().min(0).max(1),evidenceIds:z.array(Id).min(1),updatedAt:IsoTime,status:PreferenceStatus.default('active'),priority:Priority.default('normal'),mode:LearningMode.default('learn'),method:z.enum(['behaviour','agent']).optional()});
export const LearnerProfile = z.object({
  userId:Id,version:z.number().int().nonnegative(),updatedAt:IsoTime,
  preferences:z.array(Preference),
  // These independent dimensions have explicit empty initial states. Later phases own their semantics.
  goals:z.array(Goal),sourcePreferences:z.array(SourcePreference).default([]),contentPreferences:ContentPreferences.default({}),knowledge:z.array(KnowledgeState),behaviour:z.array(BehaviourSignal),behaviourCorrections:z.array(BehaviourCorrection).default([]),context:z.array(ContextEntry),exploration:z.array(ExplorationHistory),explorationLinks:z.array(ExplorationLink).default([]),explorationBudget:ExplorationBudget.default({percent:10,editionSize:10,evidenceIds:[]}),explorationCandidates:z.array(ExplorationCandidate).default([]),consolidation:ConsolidationReport.optional(),
});
export type LearnerProfile = z.infer<typeof LearnerProfile>;
export type Preference = z.infer<typeof Preference>;
export const EventResult = z.object({eventId:Id,outcome:z.enum(['recorded','applied','protected']),profileVersion:z.number().int().nonnegative(),duplicate:z.boolean()});
export type EventResult = z.infer<typeof EventResult>;
export const Evidence = z.object({id:Id,userId:Id,actor:z.enum(['user','agent','system']),event:EventInput,recordedAt:IsoTime,outcome:EventResult.shape.outcome,profileVersion:z.number().int().nonnegative()});
export type Evidence = z.infer<typeof Evidence>;
export const LearnerContext = z.object({contractVersion:z.literal(contractVersion),profile:LearnerProfile,topics:z.array(TopicInput),evidenceIds:z.array(Id),effective:z.object({interests:z.array(Preference),exclusions:z.array(CanonicalId),goals:z.array(Goal),sources:z.array(SourcePreference),content:ContentPreferences,behaviour:z.array(BehaviourSignal),knowledge:z.array(KnowledgeState),knowledgeGaps:z.array(KnowledgeGap),context:z.array(ContextEntry),focusPriorities:z.array(CanonicalId),learningBudgetMinutes:z.number().int().positive().nullable(),exploration:z.array(ExplorationCandidate),explorationBudget:ExplorationBudget})});
export type LearnerContext = z.infer<typeof LearnerContext>;
export const CompactContext=z.object({contractVersion:z.literal(contractVersion),profileVersion:z.number().int().nonnegative(),summary:z.string(),exclusions:z.array(CanonicalId),excludedSources:z.array(SourcePreference),interests:z.array(Preference),goals:z.array(Goal),sources:z.array(SourcePreference),content:ContentPreferences,knowledge:z.array(KnowledgeState),knowledgeGaps:z.array(KnowledgeGap),context:z.array(ContextEntry),focusPriorities:z.array(CanonicalId),learningBudgetMinutes:z.number().int().positive().nullable(),exploration:z.array(ExplorationCandidate),explorationBudget:ExplorationBudget,behaviour:z.array(BehaviourSignal),conflicts:z.array(ReviewConflict),restrictedTopicIds:z.array(CanonicalId),restrictedTopics:z.array(TopicInput),truncated:z.array(z.string()),topics:z.array(TopicInput),evidenceIds:z.array(Id)});
export type CompactContext=z.infer<typeof CompactContext>;
export interface ContextBuilder { build(userId:string,version?:number):LearnerContext }
