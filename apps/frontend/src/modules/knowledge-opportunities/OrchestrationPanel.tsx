import { useState } from "react";
import type {
  DiscoveryRun,
  DiscoveryEvaluation,
  DiscoveryRunRequest,
} from "@baymax/contracts/knowledge-opportunities";
import {
  validateDiscoveryRun,
  validateDiscoveryEvaluation,
} from "./services/orchestration.validators";
export default function OrchestrationPanel({
  request,
}: {
  request: (path: string, body?: unknown) => Promise<unknown>;
}) {
  const [run, setRun] = useState<DiscoveryRun>();
  const [evaluation, setEvaluation] = useState<DiscoveryEvaluation>();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [minutes, setMinutes] = useState("15"),
    [external, setExternal] = useState(false),
    [model, setModel] = useState(false);
  async function execute(input: DiscoveryRunRequest) {
    setBusy(true);
    setError("");
    try {
      setRun(
        validateDiscoveryRun(
          await request("/knowledge/orchestration/run", input),
        ),
      );
      setEvaluation(
        validateDiscoveryEvaluation(
          await request("/knowledge/orchestration/evaluation"),
        ),
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Discovery cycle failed",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel">
      <h2>Adaptive discovery</h2>
      <p className="muted">
        Monitor registered sources or build a personalized, evidence-backed
        batch for the research engine.
      </p>
      <button
        disabled={busy}
        onClick={() => void execute({ mode: "continuous", maxSources: 10 })}
      >
        Monitor due sources
      </button>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void execute({
            mode: "personalized",
            maxMinutes: Number(minutes),
            maxQueries: 10,
            maxExternalQueries: external ? 2 : 0,
            useModel: model,
          });
        }}
      >
        <label htmlFor="orchestration-minutes">
          Discovery learning minutes
        </label>
        <input
          id="orchestration-minutes"
          type="number"
          min="1"
          max="180"
          required
          value={minutes}
          onChange={(e) => setMinutes(e.target.value)}
        />
        <label>
          <input
            type="checkbox"
            checked={external}
            onChange={(e) => setExternal(e.target.checked)}
          />{" "}
          Allow targeted Crossref searches (canonical topic labels only)
        </label>
        <label>
          <input
            type="checkbox"
            checked={model}
            onChange={(e) => setModel(e.target.checked)}
          />{" "}
          Allow configured model to advise local search (sends objectives and
          queries)
        </label>
        <button disabled={busy}>Run personalized discovery</button>
      </form>
      {error && <p role="alert">{error}</p>}
      {run && (
        <>
          <p role="status">
            Discovery cycle {run.status} · {run.metrics.qualified} qualified ·{" "}
            {run.metrics.queries} local queries
          </p>
          <p>
            {run.metrics.sourcePolls} source polls · {run.metrics.inserted} new
            documents ·{" "}
            {run.metrics.plannedMinutes + run.metrics.explorationMinutes}{" "}
            minutes planned
          </p>
          {run.errors.length > 0 && (
            <ul>
              {run.errors.map((e, i) => (
                <li key={i}>
                  {e.stage}: {e.code}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {evaluation && (
        <p>
          {evaluation.usefulCount} useful of {evaluation.feedbackCount} rated
          opportunities.
        </p>
      )}
    </section>
  );
}
