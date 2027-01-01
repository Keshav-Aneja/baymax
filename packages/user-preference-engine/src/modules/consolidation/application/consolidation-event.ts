import {
  type LearnerProfile,
  type IntelligenceEvent,
} from "@baymax/contracts/user-preference-engine";
import type { IntelligenceRepository } from "../../../ports/repository.ts";

import { ProfileConsolidator } from "../domain/consolidation.ts";
export function consolidate(
  repository: IntelligenceRepository,
  profile: LearnerProfile,
  event: Extract<IntelligenceEvent, { type: "profile.consolidate" }>,
  at: string,
): void {
  const userId = profile.userId;
  const previous = profile.consolidation
    ? repository.profile(userId, at, profile.consolidation.basedOnVersion + 1)
    : undefined;
  const recent = repository
    .history(
      userId,
      "interaction.observed",
      new Date(Date.parse(at) - 30 * 86400000).toISOString(),
    )
    .flatMap((item) =>
      item.event.type === "interaction.observed" ? [item.event] : [],
    );
  profile.consolidation = new ProfileConsolidator().consolidate(
    profile,
    previous,
    repository.topics(),
    recent,
    (ids) =>
      ids.flatMap((id) => {
        const evidence = repository.findEvidence(userId, id);
        return evidence ? [evidence.recordedAt] : [];
      }),
    at,
    event.id,
  );
}
