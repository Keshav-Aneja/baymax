import type {
  EvidenceBundle,
  ResearchClaim,
  SynthesisAdvice,
} from "@baymax/contracts/research-curation";
import type { Topic } from "@baymax/contracts/user-preference-engine";
import { normalizeAssertion } from "../evidence/passages.policy.ts";
export function canonicalClaim(statement: string, topics: readonly Topic[]) {
  const text = normalizeAssertion(statement);
  const aliases = new Map(
    topics
      .flatMap((topic) =>
        [topic.label, ...topic.aliases].map(
          (alias) => [normalizeAssertion(alias), topic.id] as const,
        ),
      )
      .filter(([alias]) => alias.length > 1),
  );
  const alternatives = [...aliases.keys()]
    .sort((a, b) => b.length - a.length || a.localeCompare(b))
    .map((alias) => alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!alternatives.length) return text;
  const matcher = new RegExp(
    "(?<![\\p{L}\\p{N}])(?:" + alternatives.join("|") + ")(?![\\p{L}\\p{N}])",
    "gu",
  );
  return text.replace(matcher, (match) => "#" + (aliases.get(match) ?? match));
}
export function groupClaims(claims: ResearchClaim[], topics: readonly Topic[]) {
  const groups = new Map<string, ResearchClaim[]>();
  for (const claim of claims) {
    const key = claim.kind + ":" + canonicalClaim(claim.statement, topics);
    const previous = groups.get(key) ?? [];
    previous.push(claim);
    groups.set(key, previous);
  }
  return [...groups.values()];
}
export function validateAdvice(
  advice: SynthesisAdvice,
  bundle: EvidenceBundle,
) {
  const ids = new Set(bundle.claims.map((claim) => claim.id));
  return advice.connections.every(
    (connection) =>
      new Set(connection.claimIds).size === connection.claimIds.length &&
      connection.claimIds.every((id) => ids.has(id)),
  );
}
