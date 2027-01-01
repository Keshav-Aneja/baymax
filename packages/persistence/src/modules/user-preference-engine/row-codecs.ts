import { z } from "zod";
import {
  AssessmentQuestion,
  Evidence,
  EventInput,
  EventResult,
  TopicInput,
  IsoTime,
} from "@baymax/contracts/user-preference-engine";
export const json = (value: unknown): unknown =>
  JSON.parse(z.string().parse(value));
const definition = z.object({ definition: z.string().transform(json) });
export const topicRow = definition.transform((row) =>
  TopicInput.parse(row.definition),
);
export const questionRow = definition.transform((row) =>
  AssessmentQuestion.parse(row.definition),
);
export const evidenceRow = z
  .object({
    id: z.string(),
    user_id: z.string(),
    actor: Evidence.shape.actor,
    event: z.string().transform(json).pipe(EventInput),
    recorded_at: IsoTime,
    outcome: EventResult.shape.outcome,
    profile_version: z.number().int().nonnegative(),
  })
  .transform((row) => ({
    id: row.id,
    userId: row.user_id,
    actor: row.actor,
    event: row.event,
    recordedAt: row.recorded_at,
    outcome: row.outcome,
    profileVersion: row.profile_version,
  }));
export const fingerprintRow = z
  .object({
    fingerprint: z.string(),
    outcome: EventResult.shape.outcome,
    profile_version: z.number().int().nonnegative(),
  })
  .transform((row) => ({
    fingerprint: row.fingerprint,
    outcome: row.outcome,
    profileVersion: row.profile_version,
  }));
export const versionRow = z.object({
  version: z.number().int().nonnegative(),
  eventId: z.string().nullable(),
});
export const historyRow = z
  .object({
    event: z.string().transform(json).pipe(EventInput),
    recorded_at: IsoTime,
  })
  .transform((row) => ({ event: row.event, recordedAt: row.recorded_at }));
