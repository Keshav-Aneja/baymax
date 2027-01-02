import type {
  RoutingPlan,
  RoutedRun,
  RoutingStepState,
  RoutingStep,
  RoutingStepResult,
  RoutingTelemetry,
} from "@baymax/contracts/knowledge-opportunities";
export function initialRun(
  plan: RoutingPlan,
  id: string,
  at: string,
): RoutedRun {
  return {
    id,
    planId: plan.id,
    userId: plan.userId,
    planVersion: plan.version,
    status: "pending",
    startedAt: at,
    updatedAt: at,
    steps: plan.steps.map((step) => ({
      stepId: step.id,
      status: "pending",
      reservedCalls: 0,
    })),
    reservedCalls: 0,
    actualCalls: 0,
    uncertainCalls: 0,
    uniqueDocumentIds: [],
    eligibleEvidenceIds: [],
    sufficiency: "no-results",
    localResearch: {
      status: plan.input.runLocalResearch ? "pending" : "not-requested",
    },
  };
}
export function terminal(step: RoutingStepState) {
  return step.status !== "pending" && step.status !== "reserved";
}
export function summarise(run: RoutedRun, at: string): RoutedRun {
  const results = run.steps.flatMap((s) => (s.result ? [s.result] : []));
  const uniqueDocumentIds = [...new Set(results.flatMap((r) => r.documentIds))];
  const eligibleEvidenceIds = [
    ...new Set(results.flatMap((r) => r.eligibleEvidenceIds)),
  ];
  const reservedCalls = run.steps.reduce((n, s) => n + s.reservedCalls, 0);
  const actualCalls = results.reduce((n, r) => n + r.calls, 0);
  const uncertainCalls = run.steps
    .filter((s) => s.status === "uncertain")
    .reduce((n, s) => n + s.reservedCalls, 0);
  const localPending =
    run.localResearch.status === "pending" ||
    run.localResearch.status === "reserved";
  const anySuccess =
    run.steps.some((s) => s.status === "succeeded" || s.status === "partial") ||
    run.localResearch.status === "completed" ||
    run.localResearch.status === "partial";
  const failure =
    run.steps.some(
      (s) =>
        ["failed", "partial", "deferred", "uncertain"].includes(s.status) ||
        (s.status === "skipped" &&
          s.result?.reason !== "Primary produced new source versions"),
    ) || ["uncertain", "failed", "partial"].includes(run.localResearch.status);
  const status =
    run.steps.some((s) => !terminal(s)) || localPending
      ? "running"
      : !anySuccess
        ? "blocked"
        : failure
          ? "partial"
          : "completed";
  return {
    ...run,
    status,
    updatedAt: at,
    reservedCalls,
    actualCalls,
    uncertainCalls,
    uniqueDocumentIds: uniqueDocumentIds.slice(0, 120),
    eligibleEvidenceIds: eligibleEvidenceIds.slice(0, 120),
    sufficiency: eligibleEvidenceIds.length
      ? "potential-evidence"
      : uniqueDocumentIds.length
        ? "metadata-only"
        : "no-results",
  };
}
const leaseTimeoutMs = 5 * 60_000;
function uncertain(step: RoutingStepState, at: string): RoutingStepState {
  return {
    ...step,
    status: "uncertain",
    finishedAt: at,
    result: {
      status: "uncertain",
      executionIds: [],
      documentIds: [],
      calls: 0,
      newVersions: 0,
      eligibleEvidenceIds: [],
      reason: "Reservation may have dispatched; not retried",
    },
  };
}
/** Process failure cannot turn a dispatched or ambiguous reserved step into a fresh call. */
export function reconcileRun(
  run: RoutedRun,
  plan: RoutingPlan,
  at: string,
): RoutedRun {
  const millis = Date.parse(at);
  const steps = run.steps.map((step) =>
    step.status === "reserved" &&
    step.startedAt &&
    millis - Date.parse(step.startedAt) >= leaseTimeoutMs
      ? uncertain(step, at)
      : step,
  );
  const localResearch =
    run.localResearch.status === "reserved" &&
    run.localResearch.startedAt &&
    millis - Date.parse(run.localResearch.startedAt) >= leaseTimeoutMs
      ? { ...run.localResearch, status: "uncertain" as const }
      : run.localResearch;
  for (const [index, state] of steps.entries()) {
    const step = plan.steps.find((p) => p.id === state.stepId);
    if (state.status !== "pending" || !step?.fallbackOf) continue;
    const primary = steps.find((s) => s.stepId === step.fallbackOf);
    if (
      primary?.result &&
      terminal(primary) &&
      (primary.result.newVersions > 0 ||
        primary.result.eligibleEvidenceIds.length > 0)
    ) {
      steps[index] = {
        ...state,
        status: "skipped",
        finishedAt: at,
        result: {
          status: "skipped",
          executionIds: [],
          documentIds: [],
          calls: 0,
          newVersions: 0,
          eligibleEvidenceIds: [],
          reason: "Primary produced new source versions",
        },
      };
    }
  }
  return summarise({ ...run, steps, localResearch }, at);
}
export function reserveBatch(run: RoutedRun, plan: RoutingPlan, at: string) {
  const updated = reconcileRun(run, plan, at);
  let capacity = updated.reservedCalls;
  const active = updated.steps.filter((s) => s.status === "reserved");
  const activeProviders = new Set(
    active.flatMap(
      (s) => plan.steps.find((p) => p.id === s.stepId)?.provider ?? [],
    ),
  );
  const claimed: RoutingStep[] = [];
  const expired =
    Date.parse(at) - Date.parse(run.startedAt) >=
    plan.input.maxMinutes * 60_000;
  const steps = updated.steps.map((state) => {
    if (expired && state.status === "pending")
      return {
        ...state,
        status: "skipped" as const,
        finishedAt: at,
        result: {
          status: "skipped" as const,
          executionIds: [],
          documentIds: [],
          calls: 0,
          newVersions: 0,
          eligibleEvidenceIds: [],
          reason: "Run time budget elapsed",
        },
      };
    if (state.status !== "pending" || active.length + claimed.length >= 2)
      return state;
    const step = plan.steps.find((p) => p.id === state.stepId);
    if (!step) return state;
    if (activeProviders.has(step.provider)) return state;
    if (step.fallbackOf) {
      const primary = updated.steps.find((s) => s.stepId === step.fallbackOf);
      if (!primary || !terminal(primary)) return state;
    }
    if (
      step.branch === "acquisition" &&
      updated.steps.some(
        (s) =>
          !terminal(s) &&
          plan.steps.find((p) => p.id === s.stepId)?.branch !== "acquisition",
      )
    )
      return state;
    if (capacity + step.maxCalls > plan.input.maxCalls)
      return {
        ...state,
        status: "skipped" as const,
        finishedAt: at,
        result: {
          status: "skipped" as const,
          executionIds: [],
          documentIds: [],
          calls: 0,
          newVersions: 0,
          eligibleEvidenceIds: [],
          reason: "Run budget exhausted",
        },
      };
    capacity += step.maxCalls;
    activeProviders.add(step.provider);
    claimed.push(step);
    return {
      ...state,
      status: "reserved" as const,
      reservedCalls: step.maxCalls,
      startedAt: at,
    };
  });
  let local = updated.localResearch;
  let claimLocal = false;
  if (!claimed.length && steps.every(terminal) && local.status === "pending") {
    local = expired
      ? { status: "failed" }
      : { status: "reserved", startedAt: at };
    claimLocal = !expired;
  }
  return {
    run: summarise({ ...updated, steps, localResearch: local }, at),
    claimed,
    claimLocal,
  };
}
export function settleStep(
  run: RoutedRun,
  step: RoutingStep,
  result: RoutingStepResult,
  at: string,
): RoutedRun {
  const steps = run.steps.map((state) => {
    if (state.stepId !== step.id || state.status !== "reserved") return state;
    if (result.calls > state.reservedCalls) return uncertain(state, at);
    return { ...state, status: result.status, finishedAt: at, result };
  });
  return summarise({ ...run, steps }, at);
}
export function telemetry(
  history: readonly { plan: RoutingPlan; run: RoutedRun }[],
): RoutingTelemetry[] {
  const groups = new Map<string, RoutingTelemetry>();
  for (const { plan, run } of history)
    for (const state of run.steps) {
      if (!state.reservedCalls) continue;
      const step = plan.steps.find((p) => p.id === state.stepId);
      if (!step) continue;
      const key = [step.provider, step.capability, plan.class].join("|");
      const row = groups.get(key) ?? {
        provider: step.provider,
        capability: step.capability,
        class: plan.class,
        attempts: 0,
        calls: 0,
        successful: 0,
        addedVersions: 0,
        eligibleEvidence: 0,
        uncertain: 0,
      };
      row.attempts++;
      row.calls += state.result?.calls ?? 0;
      row.successful += state.status === "succeeded" ? 1 : 0;
      row.addedVersions += state.result?.newVersions ?? 0;
      row.eligibleEvidence += state.result?.eligibleEvidenceIds.length ?? 0;
      row.uncertain += state.status === "uncertain" ? 1 : 0;
      groups.set(key, row);
    }
  return [...groups.values()].sort(
    (a, b) =>
      a.class.localeCompare(b.class) ||
      a.provider.localeCompare(b.provider) ||
      a.capability.localeCompare(b.capability),
  );
}
