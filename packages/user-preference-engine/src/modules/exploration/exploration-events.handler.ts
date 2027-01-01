import {
  type LearnerProfile,
  type IntelligenceEvent,
} from "@baymax/contracts/user-preference-engine";
import { DomainError } from "../../shared/errors.ts";
import type { IntelligenceRepository } from "../../ports/repository.ts";
export async function applyExploration(
  repository: IntelligenceRepository,
  profile: LearnerProfile,
  event: Extract<
    IntelligenceEvent,
    {
      type:
        | "exploration.budget"
        | "exploration.linked"
        | "exploration.feedback"
        | "exploration.refresh";
    }
  >,
  at: string,
): Promise<void> {
  if (event.type === "exploration.budget")
    profile.explorationBudget = {
      percent: event.percent,
      editionSize: event.editionSize,
      evidenceIds: [event.id],
    };
  else if (event.type === "exploration.linked") {
    if (
      event.fromTopicId === event.toTopicId ||
      !(await repository.findTopic(event.fromTopicId)) ||
      !(await repository.findTopic(event.toTopicId))
    )
      throw new DomainError({
        kind: "InvalidInput",
        message: "Link must connect two distinct existing canonical topics",
      });
    profile.explorationLinks = profile.explorationLinks.filter(
      (l) =>
        !(
          (l.fromTopicId === event.fromTopicId &&
            l.toTopicId === event.toTopicId) ||
          (l.toTopicId === event.fromTopicId &&
            l.fromTopicId === event.toTopicId)
        ),
    );
    profile.explorationLinks.push({
      fromTopicId: event.fromTopicId,
      toTopicId: event.toTopicId,
      reason: event.reason,
      evidenceIds: [event.id],
    });
  } else if (event.type === "exploration.feedback") {
    const previous = profile.exploration.find(
      (e) => e.topicId === event.topicId,
    );
    if (
      !previous &&
      !profile.explorationCandidates.some((c) => c.topicId === event.topicId)
    )
      throw new DomainError({
        kind: "InvalidInput",
        message: "Feedback requires a discovered topic",
      });
    profile.exploration = profile.exploration.filter(
      (e) => e.topicId !== event.topicId,
    );
    profile.exploration.push({
      topicId: event.topicId,
      rating: event.rating,
      feedbackCount: (previous?.feedbackCount ?? 0) + 1,
      evidenceIds: [...(previous?.evidenceIds ?? []), event.id],
      updatedAt: at,
    });
  }
}
