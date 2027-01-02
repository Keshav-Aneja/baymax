import { useRef, useState, type FormEvent } from "react";
import { CurriculumRevision } from "@baymax/contracts/knowledge-opportunities/curriculum";
import type { LessonPublicView } from "@baymax/contracts/learning-sessions/lesson-draft";
import {
  FreeResponseReceipt,
  FreeResponseSubmission,
  FreeResponseAdviceRequest,
  FreeResponseReviewRequest,
} from "@baymax/contracts/learning-sessions/free-response";
import {
  ProgressionDecision,
  ProgressionApplyReceipt,
  ProgressionApplyRequest,
} from "@baymax/contracts/learning-sessions/progression";
import { request } from "../../services/api.service";

type Props = {
  token: string;
  revision: CurriculumRevision;
  lesson: LessonPublicView;
  disabled: boolean;
  perform: (label: string, task: () => Promise<void>) => Promise<void>;
  onRevisionChanged: (value: CurriculumRevision) => void;
  onProgression: (decision: ProgressionDecision) => void;
  onReviewed: () => void;
};

const statusText: Record<FreeResponseReceipt["status"], string> = {
  submitted: "Response saved · not graded",
  grading: "Feedback request pending · not graded",
  "advice-blocked": "Feedback unavailable · not graded",
  "advice-ready": "Advisory feedback · not yet reviewed",
  reviewed: "Reviewed result recorded",
};
const resultText = {
  pass: "Meets criterion",
  fail: "Needs more practice",
  uncertain: "Uncertain",
} as const;
const routeText: Record<ProgressionDecision["route"], string> = {
  advance: "Advance to the next outcome",
  bridge: "Bridge a prerequisite gap",
  practice: "Try another application",
  pending: "Preparation or review is still needed",
  complete: "Current reviewed criteria satisfied",
};

/** Owner review is distinct from a learner answer and from model advice. */
export default function CurriculumPractice({
  token,
  revision,
  lesson,
  disabled,
  perform,
  onRevisionChanged,
  onProgression,
  onReviewed,
}: Props) {
  const [answer, setAnswer] = useState("");
  const [receipt, setReceipt] = useState<FreeResponseReceipt>();
  const [consent, setConsent] = useState(false);
  const [review, setReview] = useState(false);
  const [recommendation, setRecommendation] = useState<ProgressionDecision>();
  const submission = useRef<FreeResponseSubmission | undefined>(undefined);
  const adviceId = useRef<string | undefined>(undefined);
  const curriculumPath =
    "/learning/curricula/" + encodeURIComponent(revision.curriculumId);
  const criteria = new Map(
    lesson.session.criteria.map((criterion) => [
      criterion.id,
      criterion.description,
    ]),
  );
  const outcomeNames = new Map(
    revision.draft.milestones
      .flatMap((milestone) => milestone.outcomes)
      .map((outcome) => [outcome.id, outcome.title]),
  );

  function assertReceiptBinding(result: FreeResponseReceipt) {
    if (
      result.lessonRevision !== lesson.revision ||
      result.unitId !== lesson.session.unitId ||
      result.unitRevision !== lesson.session.unitRevision
    )
      throw new Error(
        "Response receipt belongs to a different lesson or unit revision.",
      );
  }
  function startAnotherAttempt() {
    setAnswer("");
    setReceipt(undefined);
    setConsent(false);
    setReview(false);
    setRecommendation(undefined);
    submission.current = undefined;
    adviceId.current = undefined;
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (receipt || !answer.trim()) return;
    await perform("Saving your exact response before feedback…", async () => {
      submission.current ??= FreeResponseSubmission.parse({
        attemptId: crypto.randomUUID(),
        lessonRevision: lesson.revision,
        ...(lesson.session.unitId ? { unitId: lesson.session.unitId } : {}),
        answer,
      });
      const result = FreeResponseReceipt.parse(
        await request(token, curriculumPath + "/attempts", submission.current),
      );
      assertReceiptBinding(result);
      if (
        result.lessonRevision !== lesson.revision ||
        result.attemptId !== submission.current.attemptId
      )
        throw new Error(
          "Response receipt does not match the submitted exercise.",
        );
      setReceipt(result);
    });
  }
  async function feedback() {
    if (
      !receipt ||
      !consent ||
      !["submitted", "grading", "advice-blocked"].includes(receipt.status)
    )
      return;
    await perform("Requesting feedback on your response…", async () => {
      adviceId.current ??= crypto.randomUUID();
      const result = FreeResponseReceipt.parse(
        await request(
          token,
          "/learning/attempts/" +
            encodeURIComponent(receipt.attemptId) +
            "/advice",
          FreeResponseAdviceRequest.parse({
            requestId: adviceId.current,
            modelConsent: true,
          }),
        ),
      );
      assertReceiptBinding(result);
      if (
        result.attemptId !== receipt.attemptId ||
        result.answerRevision !== receipt.answerRevision ||
        result.rubricRevision !== receipt.rubricRevision
      )
        throw new Error(
          "Feedback does not match the recorded answer and rubric revisions.",
        );
      setReceipt(result);
      setReview(false);
      if (result.status === "advice-blocked") {
        adviceId.current = undefined;
        setConsent(false);
      }
    });
  }
  async function reviewFeedback() {
    if (
      receipt?.status !== "advice-ready" ||
      !receipt.adviceRevision ||
      !review
    )
      return;
    const input = FreeResponseReviewRequest.parse({
      answerRevision: receipt.answerRevision,
      rubricRevision: receipt.rubricRevision,
      adviceRevision: receipt.adviceRevision,
      approved: true,
    });
    await perform("Recording the exact reviewed exercise result…", async () => {
      const result = FreeResponseReceipt.parse(
        await request(
          token,
          "/learning/attempts/" +
            encodeURIComponent(receipt.attemptId) +
            "/review",
          input,
        ),
      );
      assertReceiptBinding(result);
      if (
        result.attemptId !== receipt.attemptId ||
        result.answerRevision !== receipt.answerRevision ||
        result.rubricRevision !== receipt.rubricRevision ||
        result.adviceRevision !== receipt.adviceRevision ||
        result.status !== "reviewed"
      )
        throw new Error(
          "The reviewed result was not confirmed for this attempt.",
        );
      setReceipt(result);
      setRecommendation(undefined);
      onReviewed();
    });
  }
  async function recommend() {
    if (receipt?.status !== "reviewed") return;
    await perform(
      "Choosing your next activity from reviewed learner evidence…",
      async () => {
        const decision = ProgressionDecision.parse(
          await request(token, curriculumPath + "/progression", {}),
        );
        if (
          decision.curriculumId !== revision.curriculumId ||
          decision.curriculumRevision !== revision.revision
        )
          throw new Error(
            "This recommendation belongs to a different curriculum revision. Reload the current plan.",
          );
        setRecommendation(decision);
        onProgression(decision);
      },
    );
  }
  async function apply() {
    if (
      !recommendation ||
      recommendation.route === "pending" ||
      recommendation.route === "complete" ||
      !recommendation.activityId
    )
      return;
    await perform("Updating your remaining learning path…", async () => {
      const result = ProgressionApplyReceipt.parse(
        await request(
          token,
          curriculumPath +
            "/progression/" +
            encodeURIComponent(recommendation.decisionId) +
            "/apply",
          ProgressionApplyRequest.parse({
            expectedRevision: revision.revision,
          }),
        ),
      );
      const current = CurriculumRevision.parse(
        await request(
          token,
          "/knowledge/curricula/" + encodeURIComponent(revision.curriculumId),
        ),
      );
      if (current.revision !== result.curriculumRevision)
        throw new Error(
          "Your curriculum changed while reloading. Open the latest plan before continuing.",
        );
      onRevisionChanged(current);
    });
  }
  const target =
    recommendation && "targetOutcomeId" in recommendation
      ? outcomeNames.get(recommendation.targetOutcomeId)
      : undefined;
  return (
    <section
      className="curriculum-practice"
      aria-labelledby="curriculum-check-heading"
    >
      <p className="curriculum-kicker">
        {lesson.session.unitId ? "Check this unit" : "Check your understanding"}{" "}
        · {lesson.check.minutes} minutes
      </p>
      <h4 id="curriculum-check-heading">Apply what you learned</h4>
      <form onSubmit={submit}>
        <label htmlFor="curriculum-answer">{lesson.check.prompt}</label>
        <textarea
          id="curriculum-answer"
          value={answer}
          required
          maxLength={6000}
          disabled={disabled || Boolean(receipt) || Boolean(submission.current)}
          onChange={(event) => setAnswer(event.target.value)}
          placeholder="Try without looking back at the example. Explain your reasoning."
        />
        {!receipt && (
          <button disabled={disabled || !answer.trim()}>
            {submission.current
              ? "Retry saving this response"
              : "Submit my response"}
          </button>
        )}
      </form>
      {!receipt && (
        <p className="muted">
          Your response is stored before any feedback. Reading or submission
          alone does not establish mastery.{" "}
          {lesson.session.unitId &&
            "This response is scoped to this exact unit; it does not complete the day."}
        </p>
      )}
      {receipt && (
        <p className="curriculum-meta" role="status">
          {statusText[receipt.status]}
        </p>
      )}
      {receipt?.reason && (
        <p className="curriculum-warning">{receipt.reason}</p>
      )}
      {receipt &&
        ["submitted", "grading", "advice-blocked"].includes(receipt.status) && (
          <div className="curriculum-surface">
            <label className="curriculum-consent">
              <input
                type="checkbox"
                disabled={disabled}
                checked={consent}
                onChange={(event) => setConsent(event.target.checked)}
              />
              <span>
                Allow Baymax to send my submitted answer, this exercise prompt,
                criteria, reference answer and grading rubric to the configured
                external LLM provider for advisory feedback.
              </span>
            </label>
            <button
              type="button"
              disabled={disabled || !consent}
              onClick={() => void feedback()}
            >
              {receipt.status === "grading"
                ? "Check feedback request"
                : receipt.status === "advice-blocked"
                  ? "Try feedback again"
                  : "Review my response"}
            </button>
          </div>
        )}
      {receipt?.feedback && (
        <article className="curriculum-feedback">
          <p className="curriculum-kicker">
            {receipt.status === "reviewed"
              ? "Reviewed evidence"
              : "Advisory model feedback"}
          </p>
          <p>{receipt.feedback.summary}</p>
          <ul className="curriculum-outcomes">
            {receipt.feedback.scores.map((score) => (
              <li key={score.criterionId}>
                <strong>
                  {criteria.get(score.criterionId) ?? "Lesson criterion"}
                </strong>
                <p>{score.feedback}</p>
                <span className="badge">{resultText[score.result]}</span>
              </li>
            ))}
          </ul>
          {receipt.status === "advice-ready" && receipt.adviceRevision && (
            <>
              <label className="curriculum-consent">
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={review}
                  onChange={(event) => setReview(event.target.checked)}
                />
                <span>
                  I reviewed this feedback against my response and approve
                  recording this exact scoped exercise result. This does not
                  certify durable mastery.
                </span>
              </label>
              <button
                type="button"
                disabled={disabled || !review}
                onClick={() => void reviewFeedback()}
              >
                Record reviewed result
              </button>
            </>
          )}
        </article>
      )}
      {receipt?.status === "reviewed" && (
        <div className="curriculum-actions">
          <button
            type="button"
            className="quiet"
            disabled={disabled}
            onClick={startAnotherAttempt}
          >
            Try another response
          </button>
        </div>
      )}
      {receipt?.status === "reviewed" && (
        <section
          className="curriculum-surface"
          aria-labelledby="curriculum-next-heading"
        >
          <p className="curriculum-kicker">What comes next?</p>
          <h4 id="curriculum-next-heading">Your next study step</h4>
          <p className="muted">
            Use reviewed evidence to decide what is ready, what needs a bridge,
            and where further practice is warranted.
          </p>
          {!recommendation && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => void recommend()}
            >
              Choose my next step
            </button>
          )}
          {recommendation && (
            <div role="status">
              <strong>{routeText[recommendation.route]}</strong>
              {target && <p>{target}</p>}
              <p>{recommendation.reason}</p>
              {recommendation.route !== "pending" &&
                recommendation.route !== "complete" &&
                recommendation.activityId && (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => void apply()}
                  >
                    Apply to my learning path
                  </button>
                )}
              {recommendation.route !== "complete" && (
                <button
                  className="quiet"
                  type="button"
                  disabled={disabled}
                  onClick={() => void recommend()}
                >
                  Refresh recommendation
                </button>
              )}
            </div>
          )}
        </section>
      )}
    </section>
  );
}
