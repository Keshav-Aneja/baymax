import { evidenceFor } from "../profiles/profile-evidence.service.ts";
import { createHash } from "node:crypto";
import type {
  Actor,
  EventResult,
  IntelligenceEvent,
  LearnerProfile,
} from "@baymax/contracts/user-preference-engine";
import { DomainError } from "../../shared/errors.ts";
import type { IntelligenceRepository } from "../../ports/repository.ts";
import { canonical } from "../../shared/canonical.ts";
import { CuriosityModeler } from "../exploration/exploration.policy.ts";
import { inferenceFresh } from "../temporal/temporal.policy.ts";
import { applyPreference } from "../preferences/preference-events.handler.ts";
import { applyContext } from "../temporal/context-events.handler.ts";
import { applyObservation } from "../behaviour/behaviour-events.handler.ts";
import { applyAssessment } from "../knowledge/assessment-events.handler.ts";
import { applyExploration } from "../exploration/exploration-events.handler.ts";
import { consolidate } from "../consolidation/consolidation-event.handler.ts";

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

async function applyEvent(
  repository: IntelligenceRepository,
  profile: LearnerProfile,
  event: IntelligenceEvent,
  at: string,
): Promise<EventResult["outcome"]> {
  switch (event.type) {
    case "preference.declared":
    case "preference.inferred":
    case "preferences.reviewed":
      return applyPreference(repository, profile, event, at);
    case "context.set":
    case "context.cleared":
      await applyContext(repository, profile, event, at);
      return "applied";
    case "interaction.observed":
    case "behaviour.corrected":
      await applyObservation(repository, profile, event, at);
      return "applied";
    case "assessment.answered":
      await applyAssessment(repository, profile, event, at);
      return "applied";
    case "exploration.budget":
    case "exploration.linked":
    case "exploration.feedback":
    case "exploration.refresh":
      await applyExploration(repository, profile, event, at);
      return "applied";
    case "profile.consolidate":
      await consolidate(repository, profile, event, at);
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

export async function recordEvent(
  repository: IntelligenceRepository,
  input: { userId: string; actor: Actor; event: IntelligenceEvent; at: string },
): Promise<EventResult> {
  const { userId, actor, event, at } = input;
  checkAuthority(actor, event);
  const fingerprint = createHash("sha256")
    .update(canonical({ actor, event }))
    .digest("hex");
  return repository.transaction(async (repository) => {
    const existing = await repository.fingerprint(userId, event.id);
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
    if ("topicId" in event && !(await repository.findTopic(event.topicId)))
      throw new DomainError({
        kind: "InvalidInput",
        message: "Unknown canonical topic",
      });
    const profile = await repository.profile(userId, at);
    const outcome = await applyEvent(repository, profile, event, at);
    if (outcome === "applied") {
      profile.version += 1;
      profile.updatedAt = at;
      const evidence = await evidenceFor(profile, repository);
      const fresh = (ids: string[]) =>
        ids.includes(event.id) ||
        inferenceFresh(
          ids.flatMap((id) => {
            const item = evidence.get(id);
            return item ? [item.recordedAt] : [];
          }),
          at,
        );
      profile.explorationCandidates = new CuriosityModeler().discover(
        profile,
        await repository.topics(),
        at,
        fresh,
      );
      await repository.saveSnapshot(profile, event.id);
    }
    await repository.appendEvidence({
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
