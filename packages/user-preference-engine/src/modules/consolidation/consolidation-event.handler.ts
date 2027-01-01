import {
  type LearnerProfile,
  type IntelligenceEvent,
} from "@baymax/contracts/user-preference-engine";
import type { IntelligenceRepository } from "../../ports/repository.ts";

import { evidenceFor } from "../profiles/profile-evidence.service.ts";
import { ProfileConsolidator } from "./consolidation.policy.ts";
export async function consolidate(
  repository: IntelligenceRepository,
  profile: LearnerProfile,
  event: Extract<IntelligenceEvent, { type: "profile.consolidate" }>,
  at: string,
): Promise<void> {
  const userId = profile.userId;
  const previous = profile.consolidation
    ? await repository.profile(
        userId,
        at,
        profile.consolidation.basedOnVersion + 1,
      )
    : undefined;
  const recent = (
    await repository.history(
      userId,
      "interaction.observed",
      new Date(Date.parse(at) - 30 * 86400000).toISOString(),
    )
  ).flatMap((item) =>
    item.event.type === "interaction.observed" ? [item.event] : [],
  );
  const evidence = await evidenceFor(profile, repository);
  profile.consolidation = new ProfileConsolidator().consolidate(
    profile,
    previous,
    await repository.topics(),
    recent,
    (ids) =>
      ids.flatMap((id) => {
        const item = evidence.get(id);
        return item ? [item.recordedAt] : [];
      }),
    at,
    event.id,
  );
}
