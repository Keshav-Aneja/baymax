import type { Outcome } from "./acquisition.validators.ts";
export type ArmSummary = {
  caseId: string;
  armId: string;
  experiment: string;
  side: "control" | "treatment";
  stratum: string;
  attempts: number;
  reserved: number;
  retained: number;
  eligible: number;
  importedNotes: number;
  permittedCorpus: number;
  relevantAtLevel: number;
  relevanceAt5: { relevant: number; retained: number };
  relevantLeads: number;
  duplicates: number;
  leads: number;
  availableGold: number;
  delivered: number;
  total: number;
  novelSupportedCriteria: number;
  goldSupported: number;
  citations: { valid: number; total: number };
  elapsedMs: number;
  outcomes: Outcome[];
  losses: Record<string, number>;
};
export function summarizeAcquisition(rows: readonly ArmSummary[]) {
  return rows
    .filter((r) => r.side === "control")
    .map((control) => {
      const treatment = rows.find(
        (r) =>
          r.caseId === control.caseId &&
          r.experiment === control.experiment &&
          r.side === "treatment",
      );
      if (!treatment) throw Error("Missing matched acquisition arm");
      const equalBudget = control.attempts === treatment.attempts;
      const usefulPerAttempt = (r: ArmSummary) =>
        r.attempts ? r.relevantAtLevel / r.attempts : null;
      return {
        caseId: control.caseId,
        experiment: control.experiment,
        stratum: control.stratum,
        equalBudget,
        attempts: control.attempts,
        usefulPerAttempt: {
          control: usefulPerAttempt(control),
          treatment: usefulPerAttempt(treatment),
        },
        relevanceAt5: {
          control: control.relevanceAt5,
          treatment: treatment.relevanceAt5,
        },
        relevantLeads: {
          control: control.relevantLeads,
          treatment: treatment.relevantLeads,
        },
        delivered: {
          control: control.delivered,
          treatment: treatment.delivered,
          delta: treatment.delivered - control.delivered,
        },
        permittedEvidence: {
          control: control.eligible,
          treatment: treatment.eligible,
          delta: treatment.eligible - control.eligible,
        },
        educationalNoteDelta: treatment.importedNotes - control.importedNotes,
        permittedCorpusDelta:
          treatment.permittedCorpus - control.permittedCorpus,
        availableGoldDelta: treatment.availableGold - control.availableGold,
        elapsedMsDelta: treatment.elapsedMs - control.elapsedMs,
        disposition:
          control.experiment === "educational-ceiling"
            ? "upper-bound-only"
            : equalBudget &&
                treatment.delivered > control.delivered &&
                treatment.relevantAtLevel > control.relevantAtLevel
              ? "promising-synthetic-only"
              : "inconclusive-or-no-gain",
      };
    });
}
