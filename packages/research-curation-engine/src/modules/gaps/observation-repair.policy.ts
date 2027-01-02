import {
  ObservationRepairDecision,
  ObservationRepairInput,
  type ObservationLocalRepair,
} from "@baymax/contracts/research-curation/observation-repair";
import type {
  EvidencePassage,
  RetrievedDocument,
} from "@baymax/contracts/research-curation";
import {
  evidenceId,
  extractPassages,
  matchesOriginal,
} from "../evidence/passages.policy.ts";

export const observationRepairVersion = "observation-repair-v1";
const normalize = (input: string) =>
  input.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();

const reserve = {
  localReads: 1,
  fixedRepairSteps: 1,
  externalCalls: 0,
  modelTokens: 0,
  costMicros: 0,
} as const;

/** Entry gate can be assessed before a run exists. Provider access failures or
 * metadata-only leads are not evidence that an ordinary *local* repair failed.
 */
export function assessObservationRepairEntry(
  input: Pick<
    ObservationRepairInput,
    "essential" | "state" | "gapKind" | "recurringGap"
  > & {
    latestLocalObservation?: ObservationRepairInput["observations"][number];
  },
) {
  if (
    !input.essential ||
    input.state === "supported" ||
    input.state === "conflicted" ||
    input.gapKind !== "evidence"
  )
    return {
      eligible: false as const,
      reason:
        "No unresolved essential evidence gap; teaching, prerequisite, rights, stale or conflicting issues remain with their own gate.",
    };
  const prior = input.latestLocalObservation;
  if (!input.recurringGap || !prior)
    return {
      eligible: false as const,
      reason:
        "No recurring essential gap after the ordinary fixed local repair is established.",
    };
  if (
    prior.kind !== "fixed-repair" ||
    !["no-gain", "poor-fit", "context-missing", "candidate-passage"].includes(
      prior.result,
    )
  )
    return {
      eligible: false as const,
      reason:
        "No eligible unresolved observation from the ordinary local repair is available.",
    };
  return { eligible: true as const, prior };
}

/**
 * Deterministic, observation-driven replacement of one already-budgeted local
 * repair. Neither a model nor source content can dispatch work through this
 * function. External follow-up is only an approval proposal.
 */
export function chooseObservationGuidedRepair(
  raw: ObservationRepairInput,
): ObservationRepairDecision {
  const input = ObservationRepairInput.parse(raw);
  const observations = [...input.observations].sort(
    (a, b) =>
      Date.parse(a.recordedAt) - Date.parse(b.recordedAt) ||
      a.actionKey.localeCompare(b.actionKey),
  );
  const base = {
    ownerId: input.ownerId,
    runId: input.runId,
    runRevision: input.runRevision,
    objectiveRevision: input.objectiveRevision,
    criterionId: input.criterionId,
    policyVersion: observationRepairVersion,
  };
  const key = (kind: string, target: unknown) =>
    evidenceId("observation-repair", [
      base.ownerId,
      base.runId,
      base.runRevision,
      base.objectiveRevision,
      base.criterionId,
      base.policyVersion,
      observations.map((item) => item.actionKey),
      kind,
      target,
    ]);
  const stop = (reason: string) =>
    ObservationRepairDecision.parse({
      ...base,
      kind: "stop",
      actionKey: key("stop", reason),
      reason,
    });
  if (
    input.adaptationUsed ||
    observations.some((entry) => entry.kind !== "fixed-repair")
  )
    return stop(
      "The single permitted observation-guided substitution was already used.",
    );
  if (
    Date.parse(input.now) >= Date.parse(input.remaining.deadline) ||
    input.remaining.fixedRepairSteps === 0
  )
    return stop(
      "The existing repair allowance is spent or the deadline has passed.",
    );
  if (
    new Set(observations.map((item) => item.actionKey)).size !==
      observations.length ||
    observations.some(
      (item) => Date.parse(item.recordedAt) > Date.parse(input.now),
    )
  )
    return stop("The observation trail is inconsistent.");
  const latestLocalObservation = observations.at(-1);
  const entry = assessObservationRepairEntry({
    essential: input.essential,
    state: input.state,
    gapKind: input.gapKind,
    recurringGap: input.recurringGap,
    ...(latestLocalObservation ? { latestLocalObservation } : {}),
  });
  if (!entry.eligible) return stop(entry.reason);
  const prior = entry.prior;
  let consecutiveNoGain = 0;
  for (const item of [...observations].reverse()) {
    if (
      ["no-gain", "poor-fit", "context-missing", "candidate-passage"].includes(
        item.result,
      )
    )
      consecutiveNoGain++;
    else break;
  }
  if (consecutiveNoGain >= 2)
    return stop(
      "The existing two-consecutive-no-gain stopping rule was reached.",
    );

  if (input.remaining.localReads > 0) {
    const context = input.contextCandidates
      .filter(
        (candidate) =>
          candidate.anchorStart > candidate.allowedStart ||
          candidate.anchorEnd < candidate.allowedEnd,
      )
      .sort(
        (a, b) =>
          b.allowedEnd - b.allowedStart - (a.allowedEnd - a.allowedStart) ||
          a.documentId.localeCompare(b.documentId) ||
          a.anchorStart - b.anchorStart,
      )[0];
    if (
      context &&
      (prior.result === "candidate-passage" ||
        prior.result === "context-missing") &&
      input.availableCapabilities.includes("inspect-context")
    ) {
      const target = {
        ...context,
        allowedStart: Math.max(context.allowedStart, context.anchorStart - 600),
        allowedEnd: Math.min(context.allowedEnd, context.anchorEnd + 600),
      };
      return ObservationRepairDecision.parse({
        ...base,
        kind: "inspect-context",
        actionKey: key("inspect-context", target),
        target,
        reason:
          "The observed passage lacks nearby context; inspect one bounded window of the same authorized current extraction.",
        reserve,
      });
    }
    const attempted = new Set(
      observations.flatMap((item) =>
        item.query ? [normalize(item.query)] : [],
      ),
    );
    const query = [...input.localQueryAlternatives].find(
      (item) => !attempted.has(normalize(item)),
    );
    if (query && input.availableCapabilities.includes("local-query"))
      return ObservationRepairDecision.parse({
        ...base,
        kind: "local-query",
        actionKey: key("local-query", normalize(query)),
        query,
        reason:
          "Ordinary repair returned no useful support; substitute one untried, locally admissible criterion-scoped query.",
        reserve,
      });
  }
  if (
    input.publicFollowupCandidate &&
    input.availableCapabilities.includes("request-approval")
  ) {
    const candidate = input.publicFollowupCandidate;
    return ObservationRepairDecision.parse({
      ...base,
      kind: "request-approval",
      actionKey: key("request-approval", [
        candidate.capability,
        normalize(candidate.query),
      ]),
      ...candidate,
      reason:
        "No local eligible repair remains; this exact proposed public follow-up needs separate explicit authorization and a new immutable routing plan.",
    });
  }
  return stop(
    "No untried permitted local action fits the existing allowance; retain the unresolved criterion.",
  );
}

/** Nearby text must be from the same authorized, current extraction artifact.
 * It is unverified candidate evidence until the existing criterion verifier runs.
 */
export function inspectAdjacentAuthorizedContext(
  repair: Extract<ObservationLocalRepair, { kind: "inspect-context" }>,
  anchor: EvidencePassage,
  current: RetrievedDocument,
): EvidencePassage[] {
  const { target } = repair;
  if (
    current.document.id !== target.documentId ||
    current.document.version !== target.documentVersion ||
    current.document.content.discoveryOnly ||
    !current.document.content.extraction ||
    anchor.id !== target.passageId ||
    anchor.field !== "description" ||
    anchor.start !== target.anchorStart ||
    anchor.end !== target.anchorEnd ||
    anchor.quarantined ||
    !matchesOriginal(anchor, current.document)
  )
    return [];
  return extractPassages([current]).filter(
    (passage) =>
      passage.id !== anchor.id &&
      passage.field === "description" &&
      passage.start >= target.allowedStart &&
      passage.end <= target.allowedEnd &&
      !passage.quarantined &&
      matchesOriginal(passage, current.document),
  );
}
