import type { FormEvent } from "react";

export type PlanningForm = {
  goal: string;
  weeks: string;
  studyDays: string;
  minutesPerDay: string;
  projectPreference: string;
  consent: boolean;
};

export default function CurriculumGoalForm({
  form,
  hasRevision,
  disabled,
  onChange,
  onSubmit,
  onCancel,
}: {
  form: PlanningForm;
  hasRevision: boolean;
  disabled: boolean;
  onChange: <K extends keyof PlanningForm>(
    key: K,
    value: PlanningForm[K],
  ) => void;
  onSubmit: (event: FormEvent) => void;
  onCancel?: () => void;
}) {
  const formHours =
    (Number(form.weeks) * Number(form.studyDays) * Number(form.minutesPerDay)) /
    60;
  return (
    <section aria-labelledby="curriculum-form-heading">
      <h3 id="curriculum-form-heading">
        {hasRevision
          ? "Revise your learning path"
          : "What do you want to learn?"}
      </h3>
      <form className="curriculum-form" onSubmit={onSubmit}>
        <label htmlFor="curriculum-goal">
          Learning goal
          <textarea
            id="curriculum-goal"
            required
            maxLength={1500}
            disabled={disabled}
            placeholder="What would you like to understand, build, or be able to explain?"
            value={form.goal}
            onChange={(event) => onChange("goal", event.target.value)}
          />
        </label>
        <div className="curriculum-form-grid">
          <label htmlFor="curriculum-weeks">
            Weeks available
            <input
              id="curriculum-weeks"
              type="number"
              min={1}
              max={52}
              step={1}
              required
              disabled={disabled}
              value={form.weeks}
              onChange={(event) => onChange("weeks", event.target.value)}
            />
          </label>
          <label htmlFor="curriculum-days">
            Study days / week
            <input
              id="curriculum-days"
              type="number"
              min={1}
              max={7}
              step={1}
              required
              disabled={disabled}
              value={form.studyDays}
              onChange={(event) => onChange("studyDays", event.target.value)}
            />
          </label>
          <label htmlFor="curriculum-minutes">
            Minutes / day
            <input
              id="curriculum-minutes"
              type="number"
              min={15}
              max={180}
              step={1}
              required
              disabled={disabled}
              value={form.minutesPerDay}
              onChange={(event) =>
                onChange("minutesPerDay", event.target.value)
              }
            />
          </label>
        </div>
        {formHours > 0 && Number.isFinite(formHours) && (
          <div className="curriculum-estimate">
            <span>Time budget</span>
            <strong>
              {Number(formHours.toFixed(1))} hours across the course
            </strong>
          </div>
        )}
        <label htmlFor="curriculum-project">
          Project or learning preferences (optional)
          <textarea
            id="curriculum-project"
            rows={2}
            maxLength={1000}
            disabled={disabled}
            value={form.projectPreference}
            placeholder="What would be a meaningful project, or what prior experience should the plan account for?"
            onChange={(event) =>
              onChange("projectPreference", event.target.value)
            }
          />
        </label>
        <label className="curriculum-consent">
          <input
            type="checkbox"
            required
            checked={form.consent}
            disabled={disabled}
            onChange={(event) => onChange("consent", event.target.checked)}
          />
          <span>
            Allow Baymax to send my goal, pace and minimal relevant learner
            context to the configured external LLM provider to propose this
            roadmap.
          </span>
        </label>
        <div className="curriculum-actions">
          <button disabled={disabled || !form.consent || !form.goal.trim()}>
            {hasRevision ? "Propose a revised roadmap" : "Build my roadmap"}
          </button>
          {hasRevision && onCancel && (
            <button
              type="button"
              className="quiet"
              disabled={disabled}
              onClick={onCancel}
            >
              Keep confirmed version
            </button>
          )}
          <small>
            No source research is dispatched by curriculum planning.
          </small>
        </div>
      </form>
    </section>
  );
}
