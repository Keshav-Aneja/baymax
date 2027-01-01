import { z } from "zod";
import {
  AssessmentQuestion,
  Evidence,
  EventInput,
  EventResult,
  TopicInput,
  IsoTime,
  LearnerProfile,
  ProfileVersion,
} from "@baymax/contracts/user-preference-engine";

const json = z.string().transform((value): unknown => JSON.parse(value));
export const profileRowValidator = z.object({
  snapshot: json.pipe(LearnerProfile),
});
export const topicRowValidator = z.object({
  definition: json.pipe(TopicInput),
});
export const questionRowValidator = z.object({
  definition: json.pipe(AssessmentQuestion),
});
export const evidenceRowValidator = z.object({
  id: z.string(),
  user_id: z.string(),
  actor: Evidence.shape.actor,
  event: json.pipe(EventInput),
  recorded_at: IsoTime,
  outcome: EventResult.shape.outcome,
  profile_version: z.number().int().nonnegative(),
});
export const fingerprintRowValidator = z.object({
  fingerprint: z.string(),
  outcome: EventResult.shape.outcome,
  profile_version: z.number().int().nonnegative(),
});
export const versionRowValidator = ProfileVersion;
export const historyRowValidator = z.object({
  event: json.pipe(EventInput),
  recorded_at: IsoTime,
});

export type EvidenceRow = z.infer<typeof evidenceRowValidator>;
export type FingerprintRow = z.infer<typeof fingerprintRowValidator>;
export type HistoryRow = z.infer<typeof historyRowValidator>;
export type ProfileRow = z.infer<typeof profileRowValidator>;
export type TopicRow = z.infer<typeof topicRowValidator>;
export type QuestionRow = z.infer<typeof questionRowValidator>;
