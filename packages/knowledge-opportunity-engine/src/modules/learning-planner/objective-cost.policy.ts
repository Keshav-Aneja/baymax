import type { ObjectiveFacet } from "@baymax/contracts/knowledge-opportunities";
import { objectiveClauses, parseFacet } from "./objective-clause.policy.ts";

/** One minute for a whole check group, in addition to the explanation. */
export function facetMinutes(role: ObjectiveFacet["role"]) {
  return (role === "definition" || role === "example" ? 2 : 3) + 1;
}
/** Use the learner's available time for explicit complete groups, rather than
 * capping every multi-part goal at the legacy six-minute default. Unknown
 * syntax and provisional introductions do not inflate this allocation. */
export function explicitGoalMinutes(objective: string, topic: string) {
  const parsed = objectiveClauses(objective);
  if (parsed.length > 16) return 6;
  const drafts = parsed
    .map((c) => parseFacet(c.command, topic))
    .filter((f) => f && !f.provisional);
  return Math.min(
    20,
    Math.max(
      6,
      drafts.reduce((sum, f) => sum + (f ? facetMinutes(f.role) : 0), 0),
    ),
  );
}
