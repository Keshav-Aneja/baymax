import { useEffect, useRef, useState } from "react";
import type {
  LearningOffer,
  NextRequest,
  SessionView,
  SessionEventInput,
} from "@baymax/contracts/learning-sessions";
import type { AssessmentAnswerResponse } from "@baymax/contracts/user-preference-engine";
import { request } from "../../services/api.service";
import {
  validateCapability,
  validateOffer,
  validateSession,
  validateSessionEvent,
  validateResult,
  validateGrade,
} from "./services/api.validators";
type Attempt = {
  id: string;
  occurredAt: string;
  questionId: string;
  choiceIndex: number;
};
type Props = {
  token: string;
  profileVersion: number;
  refresh: () => Promise<void>;
};
export default function LearningSessionView({
  token,
  profileVersion,
  refresh,
}: Props) {
  const [enabled, setEnabled] = useState(false),
    [offer, setOffer] = useState<LearningOffer>(),
    [lesson, setLesson] = useState<SessionView>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [choice, setChoice] = useState<number>(),
    [grade, setGrade] = useState<AssessmentAnswerResponse>(),
    [linked, setLinked] = useState(false),
    [minutes, setMinutes] = useState(10),
    [version, setVersion] = useState(profileVersion),
    [status, setStatus] = useState("");
  const attempt = useRef<Attempt | undefined>(undefined),
    opening = useRef<string | undefined>(undefined),
    events = useRef(new Map<string, string>()),
    generation = useRef(0);
  useEffect(() => {
    let live = true;
    void request(token, "/learning/capability")
      .then(validateCapability)
      .then((r) => {
        if (live) setEnabled(r.enabled);
      })
      .catch(() => {
        if (live) setEnabled(false);
      });
    return () => {
      live = false;
      generation.current++;
    };
  }, [token]);
  const stale = profileVersion !== version;
  const recovering = Boolean(attempt.current) && !linked;
  const locked = useRef(false);
  async function work(fn: (current: () => boolean) => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    const epoch = ++generation.current,
      current = () => generation.current === epoch;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      await fn(current);
    } catch (e) {
      if (current())
        setError(e instanceof Error ? e.message : "Request failed");
    } finally {
      locked.current = false;
      if (current()) setBusy(false);
    }
  }
  const reset = () => {
    setLesson(undefined);
    setGrade(undefined);
    setLinked(false);
    setChoice(undefined);
    attempt.current = undefined;
    opening.current = undefined;
    events.current.clear();
    setVersion(profileVersion);
  };
  function next(preference?: NextRequest["preference"]) {
    void work(async (current) => {
      const value = validateOffer(
        await request(token, "/learning/next", {
          maxMinutes: minutes,
          ...(preference ? { preference } : {}),
        }),
      );
      if (current()) {
        reset();
        setOffer(value);
      }
    });
  }
  async function record(
    id: string,
    kind: SessionEventInput["kind"],
    value?: Extract<SessionEventInput, { kind: "feedback" }>["value"],
  ) {
    const key = kind + ":" + String(value ?? "");
    let eventId = events.current.get(key);
    if (!eventId) {
      eventId = crypto.randomUUID();
      events.current.set(key, eventId);
    }
    const input =
      kind === "feedback" && value
        ? { id: eventId, kind, value }
        : { id: eventId, kind };
    validateSessionEvent(
      await request(token, "/learning/sessions/" + id + "/events", input),
    );
  }
  function open() {
    if (offer?.kind !== "offer") return;
    void work(async (current) => {
      opening.current ??= crypto.randomUUID();
      const view = validateSession(
        await request(token, "/learning/sessions", {
          id: opening.current,
          runId: offer.runId,
          unitId: offer.unitId,
        }),
      );
      await record(view.id, "opened");
      if (current()) {
        setLesson(view);
        setVersion(profileVersion);
        setOffer(undefined);
      }
    });
  }
  function answer() {
    if (!lesson || choice === undefined) return;
    void work(async (current) => {
      const input = (attempt.current ??= {
        id: crypto.randomUUID(),
        occurredAt: new Date().toISOString(),
        questionId: lesson.question.id,
        choiceIndex: choice,
      });
      const response =
        grade ??
        validateGrade(await request(token, "/assessments/answer", input));
      if (!current()) return;
      setGrade(response);
      validateResult(
        await request(token, "/learning/sessions/" + lesson.id + "/result", {
          eventId: input.id,
        }),
      );
      await record(lesson.id, "completed");
      if (current()) {
        setLinked(true);
        setStatus(
          "Assessment linked. Request a fresh lesson for your updated profile.",
        );
        await refresh();
      }
    });
  }
  if (!enabled) return null;
  return (
    <section className="panel" aria-labelledby="learning-session-heading">
      <h2 id="learning-session-heading">Your next lesson</h2>
      <p className="muted">
        Reviewed material, evidence, and a short check of understanding.
      </p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {status && <p role="status">{status}</p>}
      {(!lesson || linked || (stale && !recovering)) && (
        <>
          <label htmlFor="session-time">Minutes available</label>
          <input
            id="session-time"
            type="number"
            min={1}
            max={180}
            value={minutes}
            onChange={(e) => setMinutes(Number(e.target.value))}
          />
          <div className="row">
            <button
              disabled={
                busy ||
                minutes < 1 ||
                minutes > 180 ||
                !Number.isInteger(minutes)
              }
              onClick={() => next()}
            >
              Find next lesson
            </button>
            <button
              className="quiet"
              disabled={busy}
              onClick={() => next("bridge")}
            >
              Try a bridge
            </button>
            <button
              className="quiet"
              disabled={busy}
              onClick={() => next("challenge")}
            >
              Try a challenge
            </button>
            <button
              className="quiet"
              disabled={busy}
              onClick={() => next("alternate")}
            >
              Another approach
            </button>
          </div>
        </>
      )}
      {stale && (
        <p role="status">
          {recovering
            ? "Your profile changed. Recover the pending assessment before requesting a new lesson."
            : "Your profile changed. Request a fresh lesson."}
        </p>
      )}
      {!stale && offer?.kind === "unavailable" && (
        <p>
          {offer.reason} · Next: {offer.nextAction.replaceAll("-", " ")}
        </p>
      )}
      {!stale && offer?.kind === "offer" && (
        <div>
          <h3>{offer.outcome}</h3>
          <p>
            {offer.why} · {offer.minutes} min ·{" "}
            {offer.scope === "partial" ? "Partial scope" : "Reviewed scope"}
          </p>
          {offer.remaining.length > 0 && (
            <p>Some intended outcomes are not covered yet.</p>
          )}
          <button disabled={busy} onClick={open}>
            Open lesson
          </button>
        </div>
      )}
      {lesson && (!stale || recovering || linked) && (
        <article>
          {!stale && (
            <>
              <h3>{lesson.promise}</h3>
              <p>
                {lesson.why} · {lesson.minutes} min
              </p>
            </>
          )}
          {!stale && lesson.scope === "partial" && (
            <p role="status">
              Partial lesson. Not covered:{" "}
              {lesson.omissions
                .map((o) => o.reason.replaceAll("-", " "))
                .join(", ")}
              .
            </p>
          )}
          {!stale &&
            !linked &&
            lesson.blocks.map((block, i) => (
              <div key={i}>
                {block.kind === "example" ? (
                  <details>
                    <summary>Worked example</summary>
                    <p>{block.text}</p>
                  </details>
                ) : (
                  <p>{block.text}</p>
                )}
                <details>
                  <summary>
                    Read supporting evidence ({block.citations.length})
                  </summary>
                  {block.citations.map((c, j) => (
                    <blockquote key={j}>
                      <p>{c.exactText}</p>
                      <a href={c.source} rel="noreferrer" target="_blank">
                        Source · version {c.version}
                      </a>
                    </blockquote>
                  ))}
                </details>
              </div>
            ))}
          {!stale && !linked && (
            <fieldset disabled={busy || Boolean(attempt.current)}>
              <legend>{lesson.question.prompt}</legend>
              {lesson.question.options.map((option, i) => (
                <label key={i}>
                  <input
                    name={"choice-" + lesson.id}
                    type="radio"
                    checked={choice === i}
                    onChange={() => setChoice(i)}
                  />
                  {option}
                </label>
              ))}
            </fieldset>
          )}
          {!linked && (
            <button disabled={busy || choice === undefined} onClick={answer}>
              {grade
                ? "Retry saving result"
                : attempt.current
                  ? "Retry answer"
                  : "Check understanding"}
            </button>
          )}
          {grade && (
            <div role="status">
              <strong>
                {grade.feedback.correct ? "Correct" : "Not quite"}
              </strong>
              <p>{grade.feedback.explanation}</p>
              {grade.feedback.misconception && (
                <p>{grade.feedback.misconception}</p>
              )}
            </div>
          )}
          {linked && (
            <div className="row" aria-label="Lesson feedback">
              {(
                [
                  "useful",
                  "too_basic",
                  "too_advanced",
                  "too_long",
                  "unclear_evidence",
                  "not_relevant",
                ] as const
              ).map((value) => (
                <button
                  key={value}
                  className="quiet"
                  disabled={busy}
                  onClick={() =>
                    void work(async (current) => {
                      await record(lesson.id, "feedback", value);
                      if (current()) setStatus("Feedback saved.");
                    })
                  }
                >
                  {value.replaceAll("_", " ")}
                </button>
              ))}
            </div>
          )}
        </article>
      )}
    </section>
  );
}
