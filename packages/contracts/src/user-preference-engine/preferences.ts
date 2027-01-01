import { z } from "zod";
export const TopicName = z.string().trim().min(1).max(160);
export const PreferenceValue = z.enum(["interested", "neutral", "excluded"]);
export const PreferenceStatus = z.enum(["active", "paused", "removed"]);
export const Priority = z.enum(["low", "normal", "high"]);
export const LearningMode = z.enum([
  "learn",
  "mastery",
  "awareness",
  "exploration",
  "practical",
  "temporary",
]);
export const SourceKind = z.enum(["author", "publication", "platform"]);
export const SourceValue = z.enum(["prefer", "neutral", "exclude"]);
export const Depth = z.enum([
  "introductory",
  "intermediate",
  "technical",
  "advanced",
]);
export const Format = z.enum([
  "article",
  "research-paper",
  "newsletter",
  "thread",
  "video",
  "podcast",
  "interactive",
]);
export const Style = z.enum([
  "concise",
  "first-principles",
  "practical",
  "visual",
  "implementation-oriented",
]);
export const Change = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("interest"),
      topic: TopicName,
      value: PreferenceValue,
      priority: Priority.default("normal"),
      mode: LearningMode.default("learn"),
    })
    .strict(),
  z
    .object({
      kind: z.literal("interest-status"),
      topic: TopicName,
      status: PreferenceStatus,
    })
    .strict(),
  z
    .object({
      kind: z.literal("goal"),
      topic: TopicName,
      mode: LearningMode,
      objective: z.string().trim().min(1).max(500),
      status: PreferenceStatus.default("active"),
    })
    .strict(),
  z
    .object({
      kind: z.literal("source"),
      source: TopicName,
      sourceKind: SourceKind,
      value: SourceValue,
    })
    .strict(),
  z.object({ kind: z.literal("depth"), value: Depth.nullable() }).strict(),
  z
    .object({ kind: z.literal("formats"), value: z.array(Format).max(7) })
    .strict(),
  z
    .object({ kind: z.literal("styles"), value: z.array(Style).max(5) })
    .strict(),
]);
export type Change = z.infer<typeof Change>;
export const Interpretation = z
  .object({
    changes: z.array(Change).max(30),
    warnings: z.array(z.string().max(500)).max(30),
  })
  .strict();
export type Interpretation = z.infer<typeof Interpretation>;
export const Proposal = Interpretation.extend({
  input: z.string(),
  baseVersion: z.number().int().nonnegative(),
  interpreter: z.enum(["rules", "model"]),
});
export type Proposal = z.infer<typeof Proposal>;
const Provenance = {
  evidenceIds: z.array(z.string()).min(1),
  updatedAt: z.string().datetime({ offset: true }),
};
export const Goal = z.object({
  topicId: z.string(),
  mode: LearningMode,
  objective: z.string(),
  status: PreferenceStatus,
  ...Provenance,
});
export const SourcePreference = z.object({
  source: z.string(),
  sourceKind: SourceKind,
  value: SourceValue,
  ...Provenance,
});
export const ContentPreferences = z.object({
  depth: z.object({ value: Depth.nullable(), ...Provenance }).optional(),
  formats: z.object({ value: z.array(Format), ...Provenance }).optional(),
  styles: z.object({ value: z.array(Style), ...Provenance }).optional(),
});
