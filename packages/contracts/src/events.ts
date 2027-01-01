import { z } from "zod";
import { Id, CanonicalId, IsoTime } from "./identity";
import { Change, PreferenceValue } from "./preferences";
import {
  InteractionAction,
  InteractionMetadata,
  BehaviourDimension,
} from "./behaviour";
import { ContextSetting } from "./temporal";
import { ExplorationFeedback } from "./exploration";
const originFields = { id: Id, occurredAt: IsoTime };
export const EventInput = z.discriminatedUnion("type", [
  z
    .object({
      ...originFields,
      type: z.literal("profile.consolidate"),
      mode: z.enum(["manual", "scheduled"]),
    })
    .strict(),
  z
    .object({
      ...originFields,
      type: z.literal("exploration.budget"),
      percent: z.number().int().min(0).max(40),
      editionSize: z.number().int().min(1).max(50),
    })
    .strict(),
  z
    .object({
      ...originFields,
      type: z.literal("exploration.linked"),
      fromTopicId: CanonicalId,
      toTopicId: CanonicalId,
      reason: z.string().trim().min(1).max(300),
    })
    .strict(),
  z
    .object({
      ...originFields,
      type: z.literal("exploration.feedback"),
      topicId: CanonicalId,
      rating: ExplorationFeedback,
    })
    .strict(),
  z
    .object({ ...originFields, type: z.literal("exploration.refresh") })
    .strict(),
  z
    .object({
      ...originFields,
      type: z.literal("context.set"),
      setting: ContextSetting,
    })
    .strict(),
  z
    .object({ ...originFields, type: z.literal("context.cleared"), key: Id })
    .strict(),
  z
    .object({
      ...originFields,
      type: z.literal("assessment.answered"),
      questionId: Id,
      choiceIndex: z.number().int().min(0).max(5),
    })
    .strict(),
  z
    .object({
      ...originFields,
      type: z.literal("interaction.observed"),
      topicId: CanonicalId,
      contentId: Id,
      action: InteractionAction,
      metadata: InteractionMetadata.default({}),
    })
    .strict(),
  z
    .object({
      ...originFields,
      type: z.literal("behaviour.corrected"),
      dimension: BehaviourDimension,
      key: z.string().min(1).max(220),
      ignored: z.boolean(),
    })
    .strict(),
  z
    .object({
      ...originFields,
      type: z.literal("preferences.reviewed"),
      expectedVersion: z.number().int().nonnegative(),
      sourceText: z.string().max(4000).optional(),
      changes: z.array(Change).min(1).max(30),
    })
    .strict(),
  z
    .object({
      ...originFields,
      type: z.literal("preference.declared"),
      topicId: CanonicalId,
      value: PreferenceValue,
    })
    .strict(),
  z
    .object({
      ...originFields,
      type: z.literal("preference.inferred"),
      topicId: CanonicalId,
      value: PreferenceValue,
      confidence: z.number().min(0).max(1),
      evidenceIds: z.array(Id).min(1).max(50),
    })
    .strict(),
  z
    .object({
      ...originFields,
      type: z.literal("reading.recorded"),
      topicId: CanonicalId,
      contentId: Id,
      action: z.enum(["opened", "completed", "saved", "skipped"]),
    })
    .strict(),
  z
    .object({
      ...originFields,
      type: z.literal("feedback.recorded"),
      topicId: CanonicalId,
      contentId: Id,
      rating: z.enum(["useful", "not-useful", "too-basic", "too-advanced"]),
    })
    .strict(),
  z
    .object({
      ...originFields,
      type: z.literal("assessment.recorded"),
      topicId: CanonicalId,
      assessmentId: Id,
      score: z.number().min(0).max(1),
    })
    .strict(),
]);
export type IntelligenceEvent = z.infer<typeof EventInput>;
export type Actor = "user" | "agent" | "system";
