import { useState, type FormEvent } from "react";
import type {
  SourceCandidate,
  SourceEvaluation,
  Source,
} from "@baymax/contracts/knowledge-opportunities";
import {
  validateCandidates,
  validateEvaluation,
} from "./services/source-intelligence.validators";
import { validateSources } from "./services/source.validators";

export default function SourceIntelligencePanel({
  request,
}: {
  request: (path: string, body?: unknown) => Promise<unknown>;
}) {
  const [candidates, setCandidates] = useState<SourceCandidate[]>([]);
  const [sources, setSources] = useState<Source[]>([]);
  const [selected, setSelected] = useState("");
  const [topic, setTopic] = useState("");
  const [evaluation, setEvaluation] = useState<SourceEvaluation>();
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const base = "/knowledge/source-intelligence";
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
          : "Source intelligence request failed",
      );
    } finally {
      setBusy(false);
    }
  }
  async function discover() {
    setCandidates(validateCandidates(await request(base + "/discover", {})));
    setSources(validateSources(await request("/knowledge/sources")));
    setStatus("Source candidates refreshed.");
  }
  function evaluate(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      setEvaluation(
        validateEvaluation(
          await request(base + "/evaluate", { sourceId: selected, topic }),
        ),
      );
    });
  }
  return (
    <section className="panel">
      <h2>Source intelligence</h2>
      <p className="muted">
        Find cited sources and evaluate their observed evidence for a topic. A
        candidate is not a verified source.
      </p>
      <button disabled={busy} onClick={() => void run(discover)}>
        Discover cited sources
      </button>
      {status && <p role="status">{status}</p>}
      {error && <p role="alert">{error}</p>}
      <ul>
        {candidates.map((c) => (
          <li key={c.id}>
            <strong>{c.origin}</strong> · {c.evidence.length} citation(s) ·{" "}
            {c.status}
            {c.status === "candidate" && (
              <button
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await request(base + "/decide", {
                      candidateId: c.id,
                      status: "rejected",
                    });
                    setCandidates(
                      validateCandidates(await request(base + "/candidates")),
                    );
                  })
                }
              >
                Reject
              </button>
            )}
            {c.status === "candidate" &&
              sources.some(
                (s) =>
                  s.definition.kind === "rss" &&
                  new URL(s.definition.endpoint).origin === c.origin,
              ) && (
                <button
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      const source = sources.find(
                        (s) =>
                          s.definition.kind === "rss" &&
                          new URL(s.definition.endpoint).origin === c.origin,
                      );
                      if (!source) return;
                      await request(base + "/decide", {
                        candidateId: c.id,
                        sourceId: source.id,
                        status: "trial",
                      });
                      setCandidates(
                        validateCandidates(await request(base + "/candidates")),
                      );
                    })
                  }
                >
                  Trial registered feed
                </button>
              )}
          </li>
        ))}
      </ul>
      <form onSubmit={evaluate}>
        <label htmlFor="source-evaluation-id">Evaluate source</label>
        <select
          id="source-evaluation-id"
          value={selected}
          required
          onChange={(e) => setSelected(e.target.value)}
        >
          <option value="">Select a source</option>
          {sources.map((s) => (
            <option value={s.id} key={s.id}>
              {s.definition.name}
            </option>
          ))}
        </select>
        <label htmlFor="source-evaluation-topic">Evaluation topic</label>
        <input
          id="source-evaluation-topic"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          required
        />
        <button disabled={busy || !selected}>Evaluate evidence</button>
      </form>
      {evaluation && (
        <p role="status">
          {evaluation.relevantDocuments} relevant documents of{" "}
          {evaluation.sampleSize} sampled · {evaluation.confidence} evidence.
          Accuracy and expertise unverified.
        </p>
      )}
    </section>
  );
}
