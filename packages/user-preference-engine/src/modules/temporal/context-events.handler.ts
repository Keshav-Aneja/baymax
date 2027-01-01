import {
  type LearnerProfile,
  type IntelligenceEvent,
} from "@baymax/contracts/user-preference-engine";
import { DomainError } from "../../shared/errors.ts";
import type { IntelligenceRepository } from "../../ports/repository.ts";
export async function applyContext(
  repository: IntelligenceRepository,
  profile: LearnerProfile,
  event: Extract<
    IntelligenceEvent,
    { type: "context.set" | "context.cleared" }
  >,
  at: string,
): Promise<void> {
  if (event.type === "context.set") {
    const setting = event.setting;
    if (setting.kind === "focus" && !setting.topicId)
      throw new DomainError({
        kind: "InvalidInput",
        message: "Focus requires a canonical topic",
      });
    if (setting.topicId && !(await repository.findTopic(setting.topicId)))
      throw new DomainError({
        kind: "InvalidInput",
        message: "Unknown context topic",
      });
    if (setting.key.startsWith("auto-"))
      throw new DomainError({
        kind: "InvalidInput",
        message: "Reserved context key",
      });
    if (
      setting.kind !== "session" &&
      (setting.budgetMinutes !== undefined ||
        setting.depthOverride !== undefined)
    )
      throw new DomainError({
        kind: "InvalidInput",
        message: "Budget/depth override requires session context",
      });
    const { ttlMinutes, ...fields } = setting;
    profile.context = profile.context.filter((c) => c.key !== setting.key);
    profile.context.push({
      ...fields,
      origin: "explicit",
      status: "active",
      updatedAt: at,
      expiresAt: new Date(Date.parse(at) + ttlMinutes * 60000).toISOString(),
      evidenceIds: [event.id],
    });
  } else {
    const existing = profile.context.find((c) => c.key === event.key);
    if (!existing)
      throw new DomainError({
        kind: "NotFound",
        message: "Context entry not found",
      });
    profile.context = profile.context.filter((c) => c.key !== event.key);
    profile.context.push({
      ...existing,
      status: "cleared",
      updatedAt: at,
      evidenceIds: [...existing.evidenceIds, event.id],
    });
  }
}
