import { useEffect, useState } from "react";
import type { CurriculumDraft } from "@baymax/contracts/knowledge-opportunities/curriculum";

type Day = CurriculumDraft["studyDays"][number];

export function PlannedDay({
  day,
  draft,
}: {
  day: Day;
  draft: CurriculumDraft;
}) {
  const minutes = day.activities.reduce(
    (sum, activity) => sum + activity.minutes,
    0,
  );
  const outcomeNames = new Map(
    draft.milestones
      .flatMap((milestone) => milestone.outcomes)
      .map((outcome) => [outcome.id, outcome.title]),
  );
  return (
    <article
      className="curriculum-day-detail"
      aria-labelledby="curriculum-day-title"
    >
      <p className="curriculum-kicker">
        Day {day.day} · {minutes} minutes
      </p>
      <h4 id="curriculum-day-title">{day.promise}</h4>
      <div className="curriculum-criterion">
        <strong>You'll know you've got it when</strong>
        <p>{day.completionCriterion}</p>
      </div>
      {day.concepts.length > 0 && (
        <ul className="curriculum-chip-list" aria-label="Concepts covered">
          {day.concepts.map((concept, index) => (
            <li key={index}>{concept}</li>
          ))}
        </ul>
      )}
      <div className="curriculum-activity-track" aria-hidden="true">
        {day.activities.map((activity, index) => (
          <span
            key={index}
            className={activity.kind}
            style={{ flexGrow: activity.minutes }}
          />
        ))}
      </div>
      <ol
        className="curriculum-activities"
        aria-label="Study sequence and time allocation"
      >
        {day.activities.map((activity, index) => (
          <li key={index}>
            <strong>{activity.kind}</strong>
            <span>{activity.title}</span>
            <small>{activity.minutes} min</small>
          </li>
        ))}
      </ol>
      {day.outcomeIds.length > 0 && (
        <p className="curriculum-meta">
          Builds toward:{" "}
          {day.outcomeIds.map((id) => outcomeNames.get(id) ?? id).join(" · ")}
        </p>
      )}
    </article>
  );
}

export default function CurriculumRoadmap({
  draft,
  selectedOrdinal,
  onSelectDay,
  busy,
}: {
  draft: CurriculumDraft;
  selectedOrdinal: number;
  onSelectDay: (ordinal: number) => void;
  busy: boolean;
}) {
  const [expanded, setExpanded] = useState<number | null>(null);
  useEffect(() => {
    setExpanded(draft.milestones[0]?.week ?? null);
  }, [draft.id]);
  const selectedDay = draft.studyDays.find(
    (day) => day.ordinal === selectedOrdinal,
  );
  const outcomeNames = new Map(
    draft.milestones
      .flatMap((milestone) => milestone.outcomes)
      .map((outcome) => [outcome.id, outcome.title]),
  );
  const hours =
    (draft.request.weeks *
      draft.request.studyDays *
      draft.request.minutesPerDay) /
    60;
  return (
    <>
      <div className="curriculum-summary">
        <div>
          <p className="curriculum-kicker">Your finish line</p>
          <h3>{draft.finishLine}</h3>
          <p className="muted">{draft.request.goal}</p>
        </div>
        <dl>
          <div>
            <dt>Weeks</dt>
            <dd>{draft.request.weeks}</dd>
          </div>
          <div>
            <dt>Days/week</dt>
            <dd>{draft.request.studyDays}</dd>
          </div>
          <div>
            <dt>Min/day</dt>
            <dd>{draft.request.minutesPerDay}</dd>
          </div>
          <div>
            <dt>Budget hours</dt>
            <dd>{Number(hours.toFixed(1))}</dd>
          </div>
        </dl>
      </div>
      {draft.assumptions.length > 0 && (
        <details className="curriculum-assumptions">
          <summary>Planning assumptions ({draft.assumptions.length})</summary>
          <ul>
            {draft.assumptions.map((assumption, index) => (
              <li key={index}>{assumption}</li>
            ))}
          </ul>
        </details>
      )}
      {draft.review && (
        <details className="curriculum-surface curriculum-assumptions">
          <summary>
            Independent model review · advisory {draft.review.score}/10
          </summary>
          <p>{draft.review.summary}</p>
          <p>
            <strong>What works</strong>
          </p>
          <ul>
            {draft.review.strengths.map((strength, index) => (
              <li key={index}>{strength}</li>
            ))}
          </ul>
          {draft.review.issues.length > 0 && (
            <>
              <p>
                <strong>Remaining concerns</strong>
              </p>
              <ul>
                {draft.review.issues.map((issue, index) => (
                  <li key={index}>
                    <strong>
                      {issue.area} · {issue.severity}:
                    </strong>{" "}
                    {issue.concern}
                    <br />
                    Suggested repair: {issue.repair}
                  </li>
                ))}
              </ul>
            </>
          )}
          {draft.reviewHistory && draft.reviewHistory.length > 1 && (
            <p>
              Reviewed {draft.reviewHistory.length} revisions before returning
              this proposal.
            </p>
          )}
          <p className="curriculum-meta">
            Advisory review of the plan. It does not measure whether a learner
            has mastered these topics.
          </p>
        </details>
      )}
      <section aria-labelledby="curriculum-first-week">
        <div className="curriculum-section-heading">
          <div>
            <p className="curriculum-kicker">Start here</p>
            <h3 id="curriculum-first-week">Your first study week</h3>
            <p className="muted">
              Practice, not just reading. Each day has its own observable
              success condition.
            </p>
          </div>
        </div>
        <div className="curriculum-days" aria-label="Choose study day">
          {draft.studyDays.map((day) => (
            <button
              className="curriculum-day"
              key={day.ordinal}
              type="button"
              aria-pressed={day.ordinal === selectedOrdinal}
              disabled={busy}
              onClick={() => onSelectDay(day.ordinal)}
            >
              <span>Day {day.day}</span>
              <small>
                {day.activities.reduce(
                  (sum, activity) => sum + activity.minutes,
                  0,
                )}{" "}
                min
              </small>
            </button>
          ))}
        </div>
        {selectedDay && <PlannedDay day={selectedDay} draft={draft} />}
      </section>
      <section aria-labelledby="curriculum-roadmap-heading">
        <div className="curriculum-section-heading">
          <div>
            <p className="curriculum-kicker">The big picture</p>
            <h3 id="curriculum-roadmap-heading">Your roadmap</h3>
            <p className="muted">
              Expand a milestone to see what you’ll make and how you’ll
              demonstrate it.
            </p>
          </div>
          <span className="badge">{draft.milestones.length} milestones</span>
        </div>
        <ol className="curriculum-roadmap">
          {draft.milestones.map((milestone) => (
            <li className="curriculum-milestone" key={milestone.week}>
              <details
                open={expanded === milestone.week}
                onToggle={(event) => {
                  if (event.currentTarget.open) setExpanded(milestone.week);
                  else
                    setExpanded((current) =>
                      current === milestone.week ? null : current,
                    );
                }}
              >
                <summary>
                  <span className="curriculum-week-number">
                    <small>Week</small>
                    {milestone.week}
                  </span>
                  <span className="curriculum-milestone-title">
                    <strong>{milestone.title}</strong>
                    <small>Build: {milestone.artifact}</small>
                  </span>
                </summary>
                <ul className="curriculum-outcomes">
                  {milestone.outcomes.map((outcome) => (
                    <li key={outcome.id}>
                      <h4>{outcome.title}</h4>
                      <span className="badge">
                        {outcome.priority} · {outcome.estimatedMinutes} min
                      </span>
                      <p>
                        <strong>Done when:</strong>{" "}
                        {outcome.completionCriterion}
                      </p>
                      {outcome.prerequisiteIds.length > 0 && (
                        <p className="curriculum-prereqs">
                          Builds on:{" "}
                          {outcome.prerequisiteIds
                            .map((id) => outcomeNames.get(id) ?? id)
                            .join(" · ")}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          ))}
        </ol>
        {draft.backlog.length > 0 && (
          <details className="curriculum-backlog curriculum-warning">
            <summary>
              Not scheduled in this pace ({draft.backlog.length})
            </summary>
            <ul>
              {draft.backlog.map((item, index) => (
                <li key={index}>
                  <strong>{item.title}</strong> ({item.priority}) —{" "}
                  {item.reason}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>
    </>
  );
}
