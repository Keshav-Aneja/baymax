import { useState } from "react";
import type {
  KnowledgeOpportunity,
  OpportunityTransition,
} from "@baymax/contracts/knowledge-opportunities";
import {
  validatePlans,
  validateBank,
  validateBankBuild,
} from "./services/opportunities.validators";
export default function OpportunityBankPanel({
  request,
}: {
  request: (path: string, body?: unknown) => Promise<unknown>;
}) {
  const [bank, setBank] = useState<KnowledgeOpportunity[]>([]),
    [status, setStatus] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const base = "/knowledge/opportunities";
  async function refresh() {
    setBank(validateBank(await request(base)));
  }
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    setStatus("");
    try {
      await work();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Opportunity bank request failed",
      );
    } finally {
      setBusy(false);
    }
  }
  function build() {
    void run(async () => {
      const plans = validatePlans(await request("/knowledge/learning/plans"));
      const plan = plans[0];
      if (!plan) throw new Error("Build a learning plan first.");
      const result = validateBankBuild(
        await request(base + "/build", { planId: plan.id }),
      );
      await refresh();
      setStatus(
        result.opportunities.filter((item) => item.status === "qualified")
          .length + " qualified learning opportunities.",
      );
    });
  }
  function transition(id: string, status: OpportunityTransition["status"]) {
    void run(async () => {
      await request(base + "/transition", { id, status });
      await refresh();
    });
  }
  function rate(id: string, rating: "useful" | "not-useful") {
    void run(async () => {
      await request("/knowledge/orchestration/feedback", {
        opportunityId: id,
        rating,
      });
      setStatus("Learning feedback recorded.");
    });
  }
  return (
    <section className="panel">
      <h2>Knowledge opportunity bank</h2>
      <p className="muted">
        Qualified evidence for downstream research. Unused opportunities stay in
        the bank.
      </p>
      <button disabled={busy} onClick={build}>
        Build opportunity bank
      </button>
      <button
        className="quiet"
        disabled={busy}
        onClick={() => void run(refresh)}
      >
        Refresh opportunity bank
      </button>
      {status && <p role="status">{status}</p>}
      {error && <p role="alert">{error}</p>}
      <ul>
        {bank.map((item) => (
          <li key={item.id}>
            <strong>{item.title}</strong> · {item.status} ·{" "}
            {item.candidateDocumentIds.length} candidate(s) ·{" "}
            {item.estimatedMinutes} min
            <p>{item.discoveryReason}</p>
            {(item.status === "qualified" || item.status === "deferred") &&
              item.candidates.length > 0 && (
                <button
                  disabled={busy}
                  onClick={() => transition(item.id, "selected")}
                >
                  Select opportunity
                </button>
              )}
            {(item.status === "qualified" ||
              item.status === "selected" ||
              item.status === "discovered") && (
              <button
                disabled={busy}
                onClick={() => transition(item.id, "deferred")}
              >
                Defer opportunity
              </button>
            )}
            {(item.status === "selected" || item.status === "consumed") && (
              <>
                <button disabled={busy} onClick={() => rate(item.id, "useful")}>
                  Useful
                </button>
                <button
                  disabled={busy}
                  onClick={() => rate(item.id, "not-useful")}
                >
                  Not useful
                </button>
              </>
            )}
            {item.status === "selected" && (
              <button
                disabled={busy}
                onClick={() => transition(item.id, "consumed")}
              >
                Mark consumed
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
