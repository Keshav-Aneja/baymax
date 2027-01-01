import { useState } from "react";
import type {
  ExplorationHypothesis,
  HypothesisFeedback,
} from "@baymax/contracts/knowledge-opportunities";
import { validateHypotheses } from "./services/exploration.validators";
export default function ExplorationPanel({
  request,
}: {
  request: (path: string, body?: unknown) => Promise<unknown>;
}) {
  const [items, setItems] = useState<ExplorationHypothesis[]>([]);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [generated, setGenerated] = useState(false);
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Exploration failed");
    } finally {
      setBusy(false);
    }
  }
  function generate() {
    void run(async () => {
      setItems(
        validateHypotheses(
          await request("/knowledge/exploration/generate", {}),
        ),
      );
      setGenerated(true);
    });
  }
  function feedback(
    hypothesisId: string,
    rating: HypothesisFeedback["rating"],
  ) {
    void run(async () => {
      await request("/knowledge/exploration/feedback", {
        hypothesisId,
        rating,
      });
      setItems((previous) => previous.filter((h) => h.id !== hypothesisId));
    });
  }
  return (
    <section className="panel">
      <h2>Exploration hypotheses</h2>
      <p className="muted">
        Discover connections and new ideas within the exploration budget.
        Relationships are not verified facts.
      </p>
      <button disabled={busy} onClick={generate}>
        Generate exploration hypotheses
      </button>
      {error && <p role="alert">{error}</p>}
      {generated && <p role="status">{items.length} proposed hypotheses</p>}
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <strong>{item.targetLabel}</strong> · {item.kind} · unverified ·{" "}
            {item.estimatedMinutes} min<p>{item.reason}</p>
            <button
              disabled={busy}
              onClick={() => feedback(item.id, "interesting")}
            >
              Interesting
            </button>
            <button
              disabled={busy}
              onClick={() => feedback(item.id, "dismissed")}
            >
              Dismiss
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
