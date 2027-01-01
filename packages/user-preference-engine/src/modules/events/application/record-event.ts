import { createHash } from "node:crypto";
import type {
  Actor,
  EventResult,
  IntelligenceEvent,
  LearnerProfile,
} from "@baymax/contracts/user-preference-engine";
import { DomainError } from "../../../shared/errors.ts";
import type { IntelligenceRepository } from "../../../ports/repository.ts";
import { canonical } from "../../../shared/domain/canonical.ts";
import { CuriosityModeler } from "../../exploration/domain/exploration.ts";
import { inferenceFresh } from "../../temporal/domain/temporal.ts";
import { applyPreference } from "../../preferences/application/preference-events.ts";
import { applyContext } from "../../temporal/application/context-events.ts";
import { applyObservation } from "../../behaviour/application/behaviour-events.ts";
import { applyAssessment } from "../../knowledge/application/assessment-events.ts";
import { applyExploration } from "../../exploration/application/exploration-events.ts";
import { consolidate } from "../../consolidation/application/consolidation-event.ts";

function checkAuthority(actor: Actor, event: IntelligenceEvent): void {
  if (
    (event.type === "preference.inferred") !== (actor === "agent") ||
    (actor === "system" && event.type !== "profile.consolidate") ||
    (event.type === "profile.consolidate" &&
      (actor === "system") !== (event.mode === "scheduled"))
  ) {
    throw new DomainError({
      kind: "Forbidden",
      message: "Actor cannot submit this event type",
    });
  }
}

function applyEvent(
  repository: IntelligenceRepository,
  profile: LearnerProfile,
  event: IntelligenceEvent,
  at: string,
): EventResult["outcome"] {
  switch (event.type) {
    case "preference.declared":
    case "preference.inferred":
    case "preferences.reviewed":
      return applyPreference(repository, profile, event, at);
    case "context.set":
    case "context.cleared":
      applyContext(repository, profile, event, at);
      return "applied";
    case "interaction.observed":
    case "behaviour.corrected":
      applyObservation(repository, profile, event, at);
      return "applied";
    case "assessment.answered":
      applyAssessment(repository, profile, event, at);
      return "applied";
    case "exploration.budget":
    case "exploration.linked":
    case "exploration.feedback":
    case "exploration.refresh":
      applyExploration(repository, profile, event, at);
      return "applied";
    case "profile.consolidate":
      consolidate(repository, profile, event, at);
      return "applied";
    case "reading.recorded":
    case "feedback.recorded":
    case "assessment.recorded":
      return "recorded";
    default: {
      const exhaustive: never = event;
      return exhaustive;
    }
  }
}

export function recordEvent(
  repository: IntelligenceRepository,
  input: { userId: string; actor: Actor; event: IntelligenceEvent; at: string },
): EventResult {
  const { userId, actor, event, at } = input;
  checkAuthority(actor, event);
  const fingerprint = createHash("sha256")
    .update(canonical({ actor, event }))
    .digest("hex");
  return repository.transaction(() => {
    const existing = repository.fingerprint(userId, event.id);
    if (existing) {
      if (existing.fingerprint !== fingerprint)
        throw new DomainError({
          kind: "Conflict",
          message: "Event ID already used with different content",
        });
      return {
        eventId: event.id,
        outcome: existing.outcome,
        profileVersion: existing.profileVersion,
        duplicate: true,
      };
    }
    if ("topicId" in event && !repository.findTopic(event.topicId))
      throw new DomainError({
        kind: "InvalidInput",
        message: "Unknown canonical topic",
      });
    const profile = repository.profile(userId, at);
    const outcome = applyEvent(repository, profile, event, at);
    if (outcome === "applied") {
      profile.version += 1;
      profile.updatedAt = at;
      const fresh = (ids: string[]) =>
        ids.includes(event.id) ||
        inferenceFresh(
          ids.flatMap((id) => {
            const evidence = repository.findEvidence(userId, id);
            return evidence ? [evidence.recordedAt] : [];
          }),
          at,
        );
      profile.explorationCandidates = new CuriosityModeler().discover(
        profile,
        repository.topics(),
        at,
        fresh,
      );
      repository.saveSnapshot(profile, event.id);
    }
    repository.appendEvidence({
      userId,
      actor,
      event,
      fingerprint,
      recordedAt: at,
      outcome,
      profileVersion: profile.version,
    });
    return {
      eventId: event.id,
      outcome,
      profileVersion: profile.version,
      duplicate: false,
    };
  });
}
