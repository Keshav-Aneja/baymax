import { z } from "zod";
import { Id, IsoTime } from "./identity";
import { EventInput } from "./events";
export const EventResult = z.object({
  eventId: Id,
  outcome: z.enum(["recorded", "applied", "protected"]),
  profileVersion: z.number().int().nonnegative(),
  duplicate: z.boolean(),
});
export type EventResult = z.infer<typeof EventResult>;
export const Evidence = z.object({
  id: Id,
  userId: Id,
  actor: z.enum(["user", "agent", "system"]),
  event: EventInput,
  recordedAt: IsoTime,
  outcome: EventResult.shape.outcome,
  profileVersion: z.number().int().nonnegative(),
});
export type Evidence = z.infer<typeof Evidence>;
