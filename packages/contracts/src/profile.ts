import { z } from "zod";
import { CanonicalId, Id, IsoTime } from "./identity";
import {
  PreferenceValue,
  PreferenceStatus,
  Priority,
  LearningMode,
  Goal,
  SourcePreference,
  ContentPreferences,
} from "./preferences";
import { BehaviourSignal, BehaviourCorrection } from "./behaviour";
import { KnowledgeState } from "./knowledge";
import { ContextEntry } from "./temporal";
import {
  ExplorationHistory,
  ExplorationLink,
  ExplorationBudget,
  ExplorationCandidate,
} from "./exploration";
import { ConsolidationReport } from "./consolidation";
export const Preference = z.object({
  topicId: CanonicalId,
  value: PreferenceValue,
  origin: z.enum(["explicit", "inferred"]),
  confidence: z.number().min(0).max(1),
  evidenceIds: z.array(Id).min(1),
  updatedAt: IsoTime,
  status: PreferenceStatus.default("active"),
  priority: Priority.default("normal"),
  mode: LearningMode.default("learn"),
  method: z.enum(["behaviour", "agent"]).optional(),
});
export const LearnerProfile = z.object({
  userId: Id,
  version: z.number().int().nonnegative(),
  updatedAt: IsoTime,
  preferences: z.array(Preference),
  // These independent dimensions have explicit empty initial states. Later phases own their semantics.
  goals: z.array(Goal),
  sourcePreferences: z.array(SourcePreference).default([]),
  contentPreferences: ContentPreferences.default({}),
  knowledge: z.array(KnowledgeState),
  behaviour: z.array(BehaviourSignal),
  behaviourCorrections: z.array(BehaviourCorrection).default([]),
  context: z.array(ContextEntry),
  exploration: z.array(ExplorationHistory),
  explorationLinks: z.array(ExplorationLink).default([]),
  explorationBudget: ExplorationBudget.default({
    percent: 10,
    editionSize: 10,
    evidenceIds: [],
  }),
  explorationCandidates: z.array(ExplorationCandidate).default([]),
  consolidation: ConsolidationReport.optional(),
});
export type LearnerProfile = z.infer<typeof LearnerProfile>;
export type Preference = z.infer<typeof Preference>;
