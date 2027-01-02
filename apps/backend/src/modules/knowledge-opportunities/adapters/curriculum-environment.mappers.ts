import type { LearningEnvironmentSelection } from "@baymax/contracts/knowledge-opportunities/curriculum";

/** The owner consent covers the selected learning context, not unrestricted
 * transmission of their setup notes. Observations and timestamps remain local;
 * status is reported, never an independently measured setup result. */
export function planningEnvironment(
  selection?: LearningEnvironmentSelection | null,
) {
  if (!selection) return undefined;
  return {
    tool: selection.tool,
    runtime: selection.runtime,
    artifactId: selection.artifactId,
    artifactVersion: selection.artifactVersion,
    constraints: selection.constraints,
    setupStatus: selection.setup.status,
    authority: "owner-reported" as const,
  };
}
