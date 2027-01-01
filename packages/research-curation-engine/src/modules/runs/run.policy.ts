import type { ResearchStatus } from "@baymax/contracts/research-curation";
const transitions: Record<ResearchStatus, readonly ResearchStatus[]> = {
  pending: ["planning", "cancelled", "deferred", "blocked"],
  planning: [
    "retrieving",
    "failed",
    "blocked",
    "cancelled",
    "budget_exhausted",
  ],
  retrieving: [
    "analyzing",
    "failed",
    "blocked",
    "cancelled",
    "budget_exhausted",
  ],
  analyzing: [
    "verifying",
    "failed",
    "blocked",
    "cancelled",
    "budget_exhausted",
  ],
  verifying: [
    "synthesizing",
    "failed",
    "blocked",
    "cancelled",
    "budget_exhausted",
  ],
  synthesizing: [
    "checking_gaps",
    "failed",
    "blocked",
    "cancelled",
    "budget_exhausted",
  ],
  checking_gaps: [
    "retrieving",
    "curating",
    "failed",
    "blocked",
    "cancelled",
    "budget_exhausted",
  ],
  curating: [
    "deferred",
    "validating",
    "failed",
    "blocked",
    "cancelled",
    "budget_exhausted",
  ],
  validating: ["completed", "failed", "blocked", "cancelled"],
  completed: [],
  deferred: [],
  budget_exhausted: [],
  blocked: [],
  failed: [],
  cancelled: [],
};
export function isTerminal(status: ResearchStatus) {
  return transitions[status].length === 0;
}
export function canTransition(from: ResearchStatus, to: ResearchStatus) {
  return transitions[from].includes(to);
}
