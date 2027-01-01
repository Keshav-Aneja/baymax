import type {
  Interpretation,
  Proposal,
} from "@baymax/contracts/user-preference-engine";

export function toProposal(
  parsed: Interpretation,
  input: string,
  baseVersion: number,
  interpreter: Proposal["interpreter"],
): Proposal {
  return { ...parsed, input, baseVersion, interpreter };
}
