import { useState, type FormEvent } from "react";
import type { LearningPlan } from "@baymax/contracts/knowledge-opportunities";
import { validateLearningPlan } from "./services/learning.validators";
export default function LearningPlannerPanel({
  request,
}: {
  request: (path: string, body?: unknown) => Promise<unknown>;
}) {
  const [minutes, setMinutes] = useState("15");
  const [plan, setPlan] = useState<LearningPlan>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function generate(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      setPlan(
        validateLearningPlan(
          await request("/knowledge/learning/plan", {
            maxMinutes: Number(minutes),
          }),
        ),
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not generate learning plan",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel">
      <h2>Learning planner</h2>
      <p className="muted">
        Plan objectives from your active goals, focus and knowledge gaps, not
        just articles.
      </p>
      <form onSubmit={generate}>
        <label htmlFor="learning-minutes">Learning time budget (minutes)</label>
        <input
          id="learning-minutes"
          type="number"
          min="1"
          max="180"
          required
          value={minutes}
          onChange={(e) => setMinutes(e.target.value)}
        />
        <button disabled={busy}>Build learning plan</button>
      </form>
      {error && <p role="alert">{error}</p>}
      {plan && (
        <>
          <p role="status">
            Learning plan · profile v{plan.profileVersion} ·{" "}
            {plan.intents.reduce((sum, i) => sum + i.estimatedMinutes, 0)} /{" "}
            {plan.budgetMinutes} minutes
          </p>
          <ol>
            {plan.intents.map((intent) => (
              <li key={intent.id}>
                <strong>{intent.objective}</strong> · {intent.mode} ·{" "}
                {intent.estimatedMinutes} min<p>{intent.reason}</p>
                <ul>
                  {intent.researchQuestions.map((question) => (
                    <li key={question}>{question}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
          {plan.deferred.length > 0 && (
            <p>{plan.deferred.length} objectives deferred by constraints.</p>
          )}
        </>
      )}
    </section>
  );
}
