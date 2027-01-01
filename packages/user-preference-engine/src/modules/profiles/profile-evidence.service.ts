import type { LearnerProfile } from "@baymax/contracts/user-preference-engine";
import type { IntelligenceRepository } from "../../ports/repository.ts";
export function profileEvidenceIds(profile: LearnerProfile): string[] {
  return [
    ...new Set(
      [
        ...profile.preferences,
        ...profile.goals,
        ...profile.sourcePreferences,
        ...Object.values(profile.contentPreferences),
        ...profile.behaviour,
        ...profile.behaviourCorrections,
        ...profile.knowledge,
        ...profile.context,
        ...profile.exploration,
        ...profile.explorationLinks,
        ...profile.explorationCandidates,
        profile.explorationBudget,
        ...(profile.consolidation ? [profile.consolidation] : []),
      ].flatMap((p) => p?.evidenceIds ?? []),
    ),
  ];
}

export async function evidenceFor(
  profile: LearnerProfile,
  repository: IntelligenceRepository,
) {
  const evidence = await repository.findEvidenceBatch(
    profile.userId,
    profileEvidenceIds(profile),
  );
  return new Map(evidence.map((item) => [item.event.id, item]));
}
