import {
  type LearnerProfile,
  type IntelligenceEvent,
} from "@baymax/contracts/user-preference-engine";
import { DomainError } from "../../shared/errors.ts";
import type { IntelligenceRepository } from "../../ports/repository.ts";

import { applyReview } from "./review-preferences.handler.ts";
type PreferenceEvent = Extract<
  IntelligenceEvent,
  {
    type:
      "preference.declared" | "preference.inferred" | "preferences.reviewed";
  }
>;

export async function applyPreference(
  repository: IntelligenceRepository,
  profile: LearnerProfile,
  event: PreferenceEvent,
  at: string,
): Promise<"applied" | "protected"> {
  if (event.type === "preferences.reviewed") {
    await applyReview(repository, profile, event, at);
    return "applied";
  }
  if (event.type === "preference.inferred") {
    const evidence = await Promise.all(
      event.evidenceIds.map((id) =>
        repository.findEvidence(profile.userId, id),
      ),
    );
    if (
      evidence.some(
        (item) =>
          !item ||
          !("topicId" in item.event) ||
          item.event.topicId !== event.topicId ||
          ![
            "reading.recorded",
            "feedback.recorded",
            "assessment.recorded",
          ].includes(item.event.type),
      )
    ) {
      throw new DomainError({
        kind: "InvalidInput",
        message:
          "Inferred preference requires existing same-topic interaction evidence",
      });
    }
  }
  const existing = profile.preferences.find((p) => p.topicId === event.topicId);
  if (
    event.type === "preference.inferred" &&
    (existing?.origin === "explicit" ||
      profile.behaviourCorrections.some(
        (c) => c.dimension === "topic" && c.key === event.topicId && c.ignored,
      ) ||
      event.value === "excluded")
  )
    return "protected";
  const declared = event.type === "preference.declared";
  profile.preferences = profile.preferences.filter(
    (p) => p.topicId !== event.topicId,
  );
  profile.preferences.push({
    topicId: event.topicId,
    value: event.value,
    origin: declared ? "explicit" : "inferred",
    confidence: declared ? 1 : event.confidence,
    evidenceIds: declared
      ? [event.id]
      : [event.id, ...new Set(event.evidenceIds)],
    updatedAt: at,
    status: "active",
    priority: existing?.priority ?? "normal",
    mode: existing?.mode ?? "learn",
    ...(declared ? {} : { method: "agent" }),
  });
  profile.preferences.sort((a, b) => a.topicId.localeCompare(b.topicId));
  return "applied";
}
