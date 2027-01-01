import {
  type LearnerProfile,
  type IntelligenceEvent,
} from "@baymax/contracts/user-preference-engine";
import { DomainError } from "../../shared/errors.ts";
import type { IntelligenceRepository } from "../../ports/repository.ts";

import { applyBehaviour } from "./behaviour.policy.ts";
import { ActiveFocusAnalyzer } from "../temporal/temporal.policy.ts";

export async function applyObservation(
  repository: IntelligenceRepository,
  profile: LearnerProfile,
  event: Extract<
    IntelligenceEvent,
    { type: "interaction.observed" | "behaviour.corrected" }
  >,
  at: string,
): Promise<void> {
  if (event.type === "behaviour.corrected") {
    if (
      !profile.behaviour.some(
        (s) => s.dimension === event.dimension && s.key === event.key,
      )
    )
      throw new DomainError({
        kind: "NotFound",
        message: "Behaviour signal not found",
      });
    profile.behaviourCorrections = profile.behaviourCorrections.filter(
      (c) => c.dimension !== event.dimension || c.key !== event.key,
    );
    profile.behaviourCorrections.push({
      dimension: event.dimension,
      key: event.key,
      ignored: event.ignored,
      evidenceIds: [event.id],
      updatedAt: at,
    });
    if (event.ignored && event.dimension === "topic")
      profile.preferences = profile.preferences.filter(
        (p) => p.topicId !== event.key || p.origin === "explicit",
      );
  }
  const since = new Date(Date.parse(at) - 30 * 86400000).toISOString();
  const observations = (
    await repository.history(profile.userId, "interaction.observed", since)
  ).flatMap((item) =>
    item.event.type === "interaction.observed"
      ? [{ event: item.event, recordedAt: item.recordedAt }]
      : [],
  );
  if (event.type === "interaction.observed")
    observations.push({ event, recordedAt: at });
  applyBehaviour(
    profile,
    observations.map((item) => item.event),
    at,
  );
  if (event.type === "interaction.observed")
    new ActiveFocusAnalyzer().analyze(profile, observations, at);
}
