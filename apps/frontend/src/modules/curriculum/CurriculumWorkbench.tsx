import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  CurriculumRequest,
  type CurriculumDraft,
  type CurriculumProposal,
  type CurriculumRevision,
} from "@baymax/contracts/knowledge-opportunities/curriculum";
import {
  SessionResearchApproval,
  type SessionResearchPacket,
} from "@baymax/contracts/knowledge-opportunities/session-research";
import {
  AcquisitionInput,
  AcquisitionResult,
} from "@baymax/contracts/knowledge-opportunities";
import { ProgressionDecision } from "@baymax/contracts/learning-sessions/progression";
import type { LessonPublicView } from "@baymax/contracts/learning-sessions/lesson-draft";
import { request } from "../../services/api.service";
import CurriculumRoadmap from "./CurriculumRoadmap";
import CurriculumGoalForm, { type PlanningForm } from "./CurriculumGoalForm";
import CurriculumLesson from "./CurriculumLesson";
import CurriculumPractice from "./CurriculumPractice";
import CurriculumEnvironment from "./CurriculumEnvironment";
import StudySources from "./StudySources";
import PinnedGithubSource from "./PinnedGithubSource";
import {
  validateCurriculumProposal,
  validateCurriculumRevision,
  validateSavedCurricula,
  validatePreparedResearch,
  validateSessionResearch,
  validateLessonDraftReply,
  validateLessonApprovalReply,
  type PreparedResearch,
} from "./services/curriculum.validators";
import "./curriculum.css";

type DraftRequest = { requestKey: string; priorRunId?: string };
type BlockedDraft = { runId?: string; reason: string };

const emptyForm: PlanningForm = {
  goal: "",
  weeks: "2",
  studyDays: "5",
  minutesPerDay: "60",
  projectPreference: "",
  consent: false,
};
const fromRequest = (value: CurriculumRequest): PlanningForm => ({
  goal: value.goal,
  weeks: String(value.weeks),
  studyDays: String(value.studyDays),
  minutesPerDay: String(value.minutesPerDay),
  projectPreference: value.projectPreference ?? "",
  consent: false,
});

export default function CurriculumWorkbench({ token }: { token: string }) {
  const [form, setForm] = useState(emptyForm);
  const [proposal, setProposal] = useState<CurriculumProposal>();
  const [revision, setRevision] = useState<CurriculumRevision>();
  const [saved, setSaved] = useState<CurriculumRevision[]>([]);
  const [savedUnavailable, setSavedUnavailable] = useState(false);
  const [selectedOrdinal, setSelectedOrdinal] = useState(1);
  const [selectedUnitId, setSelectedUnitId] = useState<string>();
  const [unitProgress, setUnitProgress] = useState<ProgressionDecision>();
  const [editing, setEditing] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [allowLessonModel, setAllowLessonModel] = useState(false);
  const [prepared, setPrepared] = useState<PreparedResearch>();
  const [packet, setPacket] = useState<SessionResearchPacket>();
  const [executed, setExecuted] = useState(false);
  const [lesson, setLesson] = useState<LessonPublicView>();
  const [lessonRunId, setLessonRunId] = useState<string>();
  const [approvedLesson, setApprovedLesson] = useState(false);
  const [blockedDraft, setBlockedDraft] = useState<BlockedDraft>();
  const [retryDraft, setRetryDraft] = useState(false);
  const [acquisitions, setAcquisitions] = useState<
    Record<string, AcquisitionResult>
  >({});
  const pendingDraft = useRef<DraftRequest | undefined>(undefined);
  const lock = useRef(false);
  const active = useRef(true);
  const confirmation = useRef<string | undefined>(undefined);
  const lessonApproval = useRef<string | undefined>(undefined);
  const priorLessonRuns = useRef(new Map<string, string>());

  useEffect(() => {
    active.current = true;
    void request(token, "/knowledge/curricula")
      .then(validateSavedCurricula)
      .then((values) => {
        if (!active.current) return;
        setSaved(values);
        setSavedUnavailable(false);
      })
      .catch(() => {
        if (active.current) setSavedUnavailable(true);
      });
    return () => {
      active.current = false;
    };
  }, [token]);

  async function work(label: string, task: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(label);
    setError("");
    setStatus("");
    try {
      await task();
    } catch (cause) {
      if (active.current)
        setError(
          cause instanceof Error
            ? cause.message
            : "Request failed; please try again.",
        );
    } finally {
      lock.current = false;
      if (active.current) setBusy("");
    }
  }

  function resetLesson() {
    setAllowLessonModel(false);
    setPrepared(undefined);
    setPacket(undefined);
    setExecuted(false);
    setLesson(undefined);
    setLessonRunId(undefined);
    setApprovedLesson(false);
    setBlockedDraft(undefined);
    setRetryDraft(false);
    setAcquisitions({});
    pendingDraft.current = undefined;
    lessonApproval.current = undefined;
  }
  function chooseDay(ordinal: number) {
    if (selectedOrdinal === ordinal || lock.current) return;
    setSelectedOrdinal(ordinal);
    setSelectedUnitId(undefined);
    resetLesson();
    setError("");
    setStatus("");
  }
  function chooseUnit(id: string) {
    if (
      lock.current ||
      selectedUnit?.id === id ||
      !selectedDay?.learningUnits?.some((unit) => unit.id === id)
    )
      return;
    setSelectedUnitId(id);
    resetLesson();
    setError("");
    setStatus("");
  }
  function selectRevision(value: CurriculumRevision) {
    resetLesson();
    setRevision(value);
    setUnitProgress(undefined);
    setProposal({ kind: "draft", draft: value.draft });
    setForm(fromRequest(value.draft.request));
    setSelectedOrdinal(value.binding.ordinal);
    setSelectedUnitId(undefined);
    setDirty(false);
    setEditing(false);
    confirmation.current = undefined;
    setSaved((previous) => [
      ...previous.filter((item) => item.curriculumId !== value.curriculumId),
      value,
    ]);
  }
  function change<K extends keyof PlanningForm>(
    key: K,
    value: PlanningForm[K],
  ) {
    setForm((current) => ({ ...current, [key]: value }));
    if (key !== "consent") setDirty(true);
  }
  function startNew() {
    setForm(emptyForm);
    setProposal(undefined);
    setRevision(undefined);
    setUnitProgress(undefined);
    setSelectedUnitId(undefined);
    setDirty(false);
    setEditing(true);
    confirmation.current = undefined;
    resetLesson();
    setError("");
    setStatus("");
  }
  async function generate(event: FormEvent) {
    event.preventDefault();
    if (!form.consent) return;
    await work(
      "Planning your curriculum with the configured model…",
      async () => {
        const input = CurriculumRequest.parse({
          goal: form.goal,
          weeks: Number(form.weeks),
          studyDays: Number(form.studyDays),
          minutesPerDay: Number(form.minutesPerDay),
          ...(form.projectPreference.trim()
            ? { projectPreference: form.projectPreference }
            : {}),
          modelConsent: true,
          ...(revision
            ? {
                curriculumId: revision.curriculumId,
                expectedRevision: revision.revision,
              }
            : {}),
        });
        const result = validateCurriculumProposal(
          await request(token, "/knowledge/curricula/draft", input),
        );
        if (!active.current) return;
        setProposal(result);
        setUnitProgress(undefined);
        setDirty(false);
        confirmation.current = undefined;
        resetLesson();
        if (result.kind === "draft") {
          setSelectedOrdinal(result.draft.studyDays[0]?.ordinal ?? 1);
          setSelectedUnitId(undefined);
          setStatus("Review the roadmap and first week before confirming.");
        }
      },
    );
  }
  function applyAlternative(
    alternative: Extract<
      CurriculumProposal,
      { kind: "capacity-conflict" }
    >["alternatives"][number],
  ) {
    setForm((current) => ({
      ...current,
      weeks: String(alternative.weeks),
      studyDays: String(alternative.studyDays),
      minutesPerDay: String(alternative.minutesPerDay),
      goal: alternative.finishLine,
      consent: false,
    }));
    setDirty(true);
    setStatus(
      "Alternative loaded. Review the new finish line and pace, then generate it.",
    );
  }
  const draft: CurriculumDraft | undefined =
    proposal?.kind === "draft" ? proposal.draft : undefined;
  const confirmed = revision !== undefined && draft?.id === revision.draft.id;
  async function confirm() {
    if (!draft || dirty || confirmed) return;
    await work("Saving this exact curriculum revision…", async () => {
      confirmation.current ??= crypto.randomUUID();
      const result = validateCurriculumRevision(
        await request(token, "/knowledge/curricula/confirm", {
          draftId: draft.id,
          expectedRevision: draft.expectedRevision,
          idempotencyKey: confirmation.current,
        }),
      );
      if (!active.current) return;
      selectRevision(result);
      setStatus(
        "Curriculum confirmed. Your first study day is ready to prepare.",
      );
    });
  }
  function loadSaved(id: string) {
    if (!id) return;
    void work("Loading the latest confirmed revision…", async () => {
      const result = validateCurriculumRevision(
        await request(token, "/knowledge/curricula/" + encodeURIComponent(id)),
      );
      if (active.current) selectRevision(result);
    });
  }
  const currentLessonBase = revision
    ? "/learning/curricula/" +
      encodeURIComponent(revision.curriculumId) +
      "/lessons"
    : undefined;

  const selectedDay = draft?.studyDays.find(
    (day) => day.ordinal === selectedOrdinal,
  );
  const selectedUnit =
    selectedDay?.learningUnits?.find((unit) => unit.id === selectedUnitId) ??
    selectedDay?.learningUnits?.[0];
  const selectedUnitFields = selectedUnit ? { unitId: selectedUnit.id } : {};
  function assertSelectedBinding(result: LessonPublicView) {
    if (
      result.session.unitId !== selectedUnit?.id ||
      (selectedUnit &&
        (result.session.ordinal !== selectedOrdinal ||
          result.session.unitKind !== selectedUnit.kind ||
          result.session.unitOrdinal !==
            (selectedDay?.learningUnits?.findIndex(
              (unit) => unit.id === selectedUnit.id,
            ) ?? -1) +
              1 ||
          result.session.minutes !== selectedUnit.minutes ||
          !result.session.unitRevision))
    )
      throw new Error(
        "The server returned a lesson for a different study unit. Re-open the selected unit before continuing.",
      );
  }
  const dayKey = revision
    ? `${revision.curriculumId}/${revision.revision}/${selectedOrdinal}/${selectedUnit?.id ?? "day"}`
    : undefined;
  const previousRun = dayKey ? priorLessonRuns.current.get(dayKey) : undefined;
  async function resumeLesson() {
    if (!confirmed || !currentLessonBase) return;
    await work("Rechecking your previously authored lesson…", async () => {
      const query = new URLSearchParams();
      if (selectedUnit) query.set("unitId", selectedUnit.id);
      if (previousRun) query.set("runId", previousRun);
      const result = validateLessonApprovalReply(
        await request(
          token,
          currentLessonBase +
            "/" +
            selectedOrdinal +
            (query.size ? "?" + query.toString() : ""),
        ),
      );
      if (!active.current) return;
      if ("kind" in result) {
        setError(result.reason);
        return;
      }
      assertSelectedBinding(result);
      setLesson(result);
      setLessonRunId(previousRun);
      setApprovedLesson(result.status === "approved-rich-candidate");
      if (result.session.unitId && result.session.unitRevision) {
        setUnitProgress((previous) =>
          previous?.unitProgress?.some(
            (row) =>
              row.unitId === result.session.unitId &&
              row.unitRevision !== result.session.unitRevision,
          )
            ? undefined
            : previous,
        );
      }
      setStatus(
        selectedUnit
          ? "Previously authored lesson revalidated for this exact unit."
          : "Previously authored lesson revalidated for this study day.",
      );
    });
  }

  async function prepareResearch() {
    if (!confirmed || !revision || !currentLessonBase || !allowLessonModel)
      return;
    await work("Preparing criterion-specific source queries…", async () => {
      const result = validatePreparedResearch(
        await request(token, currentLessonBase + "/prepare", {
          expectedRevision: revision.revision,
          ordinal: selectedOrdinal,
          ...selectedUnitFields,
          modelConsent: true,
        }),
      );
      if (!active.current) return;
      setPrepared(result);
      setPacket(result.packet);
      setRetryDraft(false);
      pendingDraft.current = undefined;
      setAcquisitions({});
      setExecuted(false);
      setLesson(undefined);
      setLessonRunId(undefined);
      setApprovedLesson(false);
    });
  }
  async function acquireSources(criterionIds: string[]) {
    if (!prepared || !packet || !criterionIds.length) return;
    await work(
      "Searching only the approved providers and queries…",
      async () => {
        const approval = SessionResearchApproval.parse({
          request: prepared.request,
          profileVersion: prepared.packet.profileVersion,
          plans: prepared.packet.criteria.flatMap((criterion) =>
            criterionIds.includes(criterion.criterionId) && criterion.plan
              ? [
                  {
                    criterionId: criterion.criterionId,
                    planId: criterion.plan.id,
                    planVersion: criterion.plan.version,
                    consent: true,
                  },
                ]
              : [],
          ),
        });
        const result = validateSessionResearch(
          await request(token, "/knowledge/session-research/execute", approval),
        );
        if (!active.current) return;
        setPacket(result);
        setExecuted(true);
        pendingDraft.current = undefined;
        setRetryDraft(false);
        setAcquisitions({});
        setLesson(undefined);
        setLessonRunId(undefined);
        setApprovedLesson(false);
      },
    );
  }
  async function acquireLead(input: AcquisitionInput) {
    if (!confirmed || !packet) return;
    await work("Fetching the exact permitted source…", async () => {
      const selected = AcquisitionInput.parse(input);
      const result = AcquisitionResult.parse(
        await request(token, "/knowledge/acquisition/execute", selected),
      );
      if (!active.current) return;
      setAcquisitions((current) => ({
        ...current,
        [`${selected.documentId}/${selected.documentVersion}`]: result,
      }));
      if (result.outcome === "acquired" || result.outcome === "unchanged") {
        setStatus(
          "Permitted source text available. Preview source searches again to refresh candidates, or explicitly author a new lesson from current evidence.",
        );
        setRetryDraft(false);
        pendingDraft.current = undefined;
        setLesson(undefined);
        setLessonRunId(undefined);
        setApprovedLesson(false);
      }
    });
  }
  async function authorLesson(priorRunId?: string, retry = false) {
    if (
      !confirmed ||
      !revision ||
      !currentLessonBase ||
      !allowLessonModel ||
      lock.current
    )
      return;
    if (!retry)
      pendingDraft.current = {
        requestKey: crypto.randomUUID(),
        ...(priorRunId ? { priorRunId } : {}),
      };
    const attempt = pendingDraft.current;
    if (!attempt) return;
    await work(
      attempt.priorRunId
        ? "Improving this draft from reviewed feedback…"
        : "Writing and reviewing a tailored lesson…",
      async () => {
        let result;
        try {
          result = validateLessonDraftReply(
            await request(token, currentLessonBase + "/draft", {
              expectedRevision: revision.revision,
              ordinal: selectedOrdinal,
              ...selectedUnitFields,
              modelConsent: true,
              requestKey: attempt.requestKey,
              ...(attempt.priorRunId ? { priorRunId: attempt.priorRunId } : {}),
            }),
          );
        } catch (cause) {
          if (active.current) setRetryDraft(true);
          throw cause;
        }
        if (!active.current) return;
        pendingDraft.current = undefined;
        setRetryDraft(false);
        setApprovedLesson(false);
        lessonApproval.current = undefined;
        if (result.kind === "blocked") {
          setLesson(undefined);
          setLessonRunId(undefined);
          setBlockedDraft({
            reason: result.reason,
            ...(result.runId ? { runId: result.runId } : {}),
          });
          return;
        }
        assertSelectedBinding(result.lesson);
        setBlockedDraft(undefined);
        setLesson(result.lesson);
        setLessonRunId(result.runId);
        if (dayKey) priorLessonRuns.current.set(dayKey, result.runId);
        setStatus(
          "The lesson draft passed instructional review and needs owner approval.",
        );
      },
    );
  }
  async function approveLesson() {
    if (
      !confirmed ||
      !revision ||
      !currentLessonBase ||
      !lesson ||
      !lessonRunId ||
      approvedLesson
    )
      return;
    await work(
      "Confirming the reviewed source and lesson revision…",
      async () => {
        lessonApproval.current ??= crypto.randomUUID();
        const result = validateLessonApprovalReply(
          await request(
            token,
            currentLessonBase + "/" + selectedOrdinal + "/approve",
            {
              expectedRevision: revision.revision,
              ...selectedUnitFields,
              runId: lessonRunId,
              draftRevision: lesson.revision,
              idempotencyKey: lessonApproval.current,
            },
          ),
        );
        if (!active.current) return;
        if ("kind" in result) {
          setError(result.reason);
          return;
        }
        assertSelectedBinding(result);
        if (result.status !== "approved-rich-candidate")
          throw new Error("The server did not approve this lesson revision.");
        if (result.revision !== lesson.revision)
          throw new Error(
            "The lesson revision changed. Request the current reviewed lesson before proceeding.",
          );
        setLesson(result);
        setApprovedLesson(true);
        setUnitProgress(undefined);
        setStatus("Exact lesson revision approved.");
      },
    );
  }
  async function refreshUnitProgress() {
    if (!revision || !confirmed) return;
    await work("Checking exact reviewed unit evidence…", async () => {
      const result = ProgressionDecision.parse(
        await request(
          token,
          "/learning/curricula/" +
            encodeURIComponent(revision.curriculumId) +
            "/progression",
          {},
        ),
      );
      if (
        result.curriculumId !== revision.curriculumId ||
        result.curriculumRevision !== revision.revision
      )
        throw new Error(
          "This progress record belongs to a different curriculum revision.",
        );
      setUnitProgress(result);
    });
  }
  function focusStudySection(id: string) {
    const heading = document.getElementById(id);
    if (!heading) return;
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ block: "start", behavior: "auto" });
  }
  const disabled = Boolean(busy);
  return (
    <section
      className="curriculum-workbench"
      aria-labelledby="curriculum-heading"
      aria-busy={disabled}
    >
      <div className="curriculum-hero">
        <div>
          <p className="curriculum-kicker">
            Baymax · Your personal learning path
          </p>
          <h2 id="curriculum-heading">Learn something, deeply.</h2>
          <p className="muted">
            Decide what you want to be able to do. Build the missing
            foundations, put ideas into practice, and verify your understanding.
          </p>
        </div>
        <div className="curriculum-icon" aria-hidden="true">
          ◎
        </div>
      </div>
      <div className="curriculum-body">
        {saved.length > 0 && (
          <div className="curriculum-saved">
            <label htmlFor="saved-curriculum">Saved curricula</label>
            <select
              id="saved-curriculum"
              value={revision?.curriculumId ?? ""}
              disabled={disabled}
              onChange={(event) => loadSaved(event.target.value)}
            >
              <option value="">Select a learning path</option>
              {saved.map((item) => (
                <option key={item.curriculumId} value={item.curriculumId}>
                  {item.draft.request.goal} · v{item.revision}
                </option>
              ))}
            </select>
            <button
              className="quiet"
              type="button"
              disabled={disabled}
              onClick={startNew}
            >
              New goal
            </button>
          </div>
        )}
        {savedUnavailable && (
          <p className="curriculum-meta" role="status">
            Saved curricula could not be loaded. You can still request a new
            plan.
          </p>
        )}
        {editing && (
          <CurriculumGoalForm
            form={form}
            hasRevision={Boolean(revision)}
            disabled={disabled}
            onChange={change}
            onSubmit={generate}
            onCancel={revision ? () => selectRevision(revision) : undefined}
          />
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {status && (
          <p className="status" role="status">
            {status}
          </p>
        )}
        {busy && (
          <p className="curriculum-loading" role="status">
            {busy}
          </p>
        )}
        {proposal?.kind === "clarification" && (
          <div className="curriculum-warning">
            <h4>A little more context would help</h4>
            <ul>
              {proposal.questions.map((question, index) => (
                <li key={index}>{question}</li>
              ))}
            </ul>
            <p>
              Add your answers to the goal or project preference above and try
              again.
            </p>
          </div>
        )}
        {proposal?.kind === "capacity-conflict" && (
          <section className="curriculum-warning">
            <h4>The goal doesn't fit your available time</h4>
            <p>{proposal.reason}</p>
            {proposal.alternatives.map((alternative, index) => (
              <div key={index}>
                <p>
                  <strong>{alternative.finishLine}</strong>
                  <br />
                  {alternative.weeks} weeks · {alternative.studyDays} days/week
                  · {alternative.minutesPerDay} min/day
                </p>
                <button
                  className="quiet"
                  type="button"
                  disabled={disabled}
                  onClick={() => applyAlternative(alternative)}
                >
                  Use this alternative
                </button>
              </div>
            ))}
            <details>
              <summary>Deferred outcomes</summary>
              <ul>
                {proposal.backlog.map((item, index) => (
                  <li key={index}>
                    {item.title} — {item.reason}
                  </li>
                ))}
              </ul>
            </details>
          </section>
        )}
        {draft && (
          <>
            <div className="curriculum-section-heading">
              <span className="badge">
                {confirmed
                  ? `Confirmed · revision ${revision.revision}`
                  : "Draft · not saved as your learning path"}
              </span>
              {confirmed && !editing && (
                <div className="curriculum-actions">
                  <button
                    className="quiet"
                    disabled={disabled}
                    type="button"
                    onClick={() => setEditing(true)}
                  >
                    Edit goal or pace
                  </button>
                  <button
                    className="quiet"
                    type="button"
                    disabled={disabled}
                    onClick={startNew}
                  >
                    New goal
                  </button>
                </div>
              )}
            </div>
            {confirmed && !editing && selectedDay && (
              <nav
                className="curriculum-study-shortcut"
                aria-label="Current study shortcuts"
              >
                <div>
                  <p className="curriculum-kicker">
                    Day {selectedDay.day}
                    {selectedUnit
                      ? ` · ${selectedUnit.kind} · ${selectedUnit.minutes} min`
                      : ""}
                  </p>
                  <h3>{selectedUnit?.title ?? selectedDay.promise}</h3>
                  <p className="curriculum-meta">
                    {lesson
                      ? approvedLesson
                        ? "Approved lesson ready to study"
                        : "Reviewed lesson preview · approval pending"
                      : "Select a saved lesson to continue, or prepare a new one below."}
                  </p>
                </div>
                <div className="curriculum-actions">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      lesson
                        ? focusStudySection("curriculum-lesson-heading")
                        : void resumeLesson()
                    }
                  >
                    {lesson
                      ? approvedLesson
                        ? selectedUnit
                          ? "Study this unit"
                          : "Study this day"
                        : "Review lesson preview"
                      : selectedUnit
                        ? "Open saved unit"
                        : "Open saved study day"}
                  </button>
                  <button
                    type="button"
                    className="quiet"
                    onClick={() => focusStudySection("curriculum-first-week")}
                  >
                    Choose day or unit
                  </button>
                </div>
              </nav>
            )}
            {dirty && !confirmed && (
              <p className="curriculum-warning">
                Your inputs changed. Regenerate the draft before confirming.
              </p>
            )}
            <CurriculumRoadmap
              draft={draft}
              selectedOrdinal={selectedOrdinal}
              onSelectDay={chooseDay}
              {...(selectedUnit ? { selectedUnitId: selectedUnit.id } : {})}
              onSelectUnit={chooseUnit}
              {...(confirmed && unitProgress?.unitProgress
                ? { unitProgress: unitProgress.unitProgress }
                : {})}
              busy={disabled}
            />
            {confirmed &&
              !editing &&
              draft.studyDays.some((day) =>
                Boolean(day.learningUnits?.length),
              ) && (
                <div className="curriculum-actions">
                  <button
                    className="quiet"
                    type="button"
                    disabled={disabled}
                    onClick={() => void refreshUnitProgress()}
                  >
                    Refresh reviewed unit progress
                  </button>
                  <small>
                    {unitProgress?.unitProgress
                      ? "Statuses reflect reviewed criteria only; they do not prove durable mastery."
                      : "No progress snapshot loaded. Refresh to see actual reviewed unit evidence."}
                  </small>
                </div>
              )}
            {!confirmed && (
              <div className="curriculum-actions">
                <button
                  type="button"
                  disabled={disabled || dirty}
                  onClick={() => void confirm()}
                >
                  Confirm this exact curriculum
                </button>
                <small>
                  You can revise the goal or pace later without replacing
                  previous revisions.
                </small>
              </div>
            )}
            {confirmed && !editing && revision && (
              <CurriculumEnvironment
                key={`${revision.curriculumId}/${revision.revision}`}
                revision={revision}
                token={token}
                disabled={disabled}
                perform={work}
                onRevisionChanged={(value) => {
                  selectRevision(value);
                  setStatus(
                    "Owner-reported environment saved as a new revision. Review and prepare the current lessons again.",
                  );
                }}
              />
            )}
            {confirmed && !editing && selectedDay && (
              <section
                className="curriculum-surface"
                aria-labelledby="curriculum-start-study"
              >
                <div className="curriculum-section-heading">
                  <div>
                    <p className="curriculum-kicker">From roadmap to lesson</p>
                    <h3 id="curriculum-start-study">
                      {selectedUnit
                        ? `Prepare ${selectedUnit.title}`
                        : `Prepare day ${selectedDay.day}`}
                    </h3>
                    <p className="muted">
                      Use real sources and a reviewed explanation of{" "}
                      {selectedUnit
                        ? "this unit’s specific objective."
                        : "today’s objective."}
                    </p>
                  </div>
                </div>
                <label className="curriculum-consent">
                  <input
                    type="checkbox"
                    checked={allowLessonModel}
                    disabled={disabled}
                    onChange={(event) =>
                      setAllowLessonModel(event.target.checked)
                    }
                  />
                  <span>
                    Allow Baymax to send{" "}
                    {selectedUnit ? "this unit’s" : "this study day’s"}{" "}
                    objective, minimal relevant learner context and permitted
                    evidence to the configured external LLM provider to plan
                    research and teach.
                  </span>
                </label>
                <div className="curriculum-actions">
                  <button
                    className={lesson ? undefined : "quiet"}
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      lesson
                        ? focusStudySection("curriculum-lesson-heading")
                        : void resumeLesson()
                    }
                  >
                    {lesson
                      ? approvedLesson
                        ? "Jump to lesson"
                        : "Jump to lesson preview"
                      : previousRun
                        ? "Resume previously authored lesson"
                        : "Open saved lesson"}
                  </button>
                  <button
                    type="button"
                    className="quiet"
                    disabled={disabled || !allowLessonModel}
                    onClick={() => void prepareResearch()}
                  >
                    Preview source searches
                  </button>
                  {!blockedDraft && !retryDraft && (
                    <button
                      type="button"
                      disabled={disabled || !allowLessonModel}
                      onClick={() => void authorLesson()}
                    >
                      {lesson
                        ? "Author another reviewed lesson"
                        : "Author a reviewed lesson"}
                    </button>
                  )}
                  {retryDraft && (
                    <button
                      type="button"
                      disabled={disabled || !allowLessonModel}
                      onClick={() => void authorLesson(undefined, true)}
                    >
                      Retry same draft request
                    </button>
                  )}
                </div>
                {blockedDraft && (
                  <div className="curriculum-warning" role="status">
                    <h4>Draft not ready for teaching</h4>
                    <p>{blockedDraft.reason}</p>
                    <div className="curriculum-actions">
                      {blockedDraft.runId && (
                        <button
                          type="button"
                          disabled={disabled || !allowLessonModel || retryDraft}
                          onClick={() => void authorLesson(blockedDraft.runId)}
                        >
                          Improve draft
                        </button>
                      )}
                      <button
                        className="quiet"
                        type="button"
                        disabled={disabled || !allowLessonModel}
                        onClick={() => void authorLesson()}
                      >
                        Start fresh draft
                      </button>
                    </div>
                    <p className="curriculum-meta">
                      Improvement uses the previous reviewed attempt where its
                      binding is still valid. If revision feedback cannot be
                      verified, explicitly start fresh. Each new attempt makes
                      another model request.
                    </p>
                  </div>
                )}
                {retryDraft && !blockedDraft && (
                  <p className="curriculum-meta">
                    Retrying the same request preserves its request key rather
                    than starting another authoring attempt.
                  </p>
                )}
                <p className="curriculum-meta">
                  Preview and explicitly approve public provider queries before
                  external source acquisition. A lesson can also use eligible
                  existing material; insufficient support blocks delivery.
                </p>
              </section>
            )}
            {confirmed && !editing && selectedDay && (
              <PinnedGithubSource
                key={dayKey}
                token={token}
                disabled={disabled}
                perform={work}
                onImported={() => {
                  setPrepared(undefined);
                  setPacket(undefined);
                  setExecuted(false);
                  setAcquisitions({});
                  setLesson(undefined);
                  setLessonRunId(undefined);
                  setApprovedLesson(false);
                  setRetryDraft(false);
                  pendingDraft.current = undefined;
                  setStatus(
                    "Pinned source retained. Re-preview source searches to review the current local candidates. No further provider calls were dispatched.",
                  );
                }}
              />
            )}
            {confirmed && !editing && packet && (
              <StudySources
                packet={packet}
                busy={disabled}
                executed={executed}
                onApprove={(criteria) => void acquireSources(criteria)}
                acquisitions={acquisitions}
                onAcquire={(input) => void acquireLead(input)}
              />
            )}
            {confirmed && !editing && lesson && (
              <>
                <CurriculumLesson
                  lesson={lesson}
                  approved={approvedLesson}
                  onChooseStudy={() =>
                    focusStudySection("curriculum-first-week")
                  }
                />
                {!approvedLesson && (
                  <div className="curriculum-actions">
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => void approveLesson()}
                    >
                      Approve this exact reviewed lesson
                    </button>
                    <small>
                      Approval rechecks the lesson's revision and eligible
                      evidence.
                    </small>
                  </div>
                )}
                {approvedLesson && revision && (
                  <CurriculumPractice
                    key={`${dayKey}/${lesson.revision}`}
                    token={token}
                    revision={revision}
                    lesson={lesson}
                    disabled={disabled}
                    perform={work}
                    onProgression={setUnitProgress}
                    onReviewed={() => setUnitProgress(undefined)}
                    onRevisionChanged={(value) => {
                      selectRevision(value);
                      setStatus(
                        "Current learning path loaded from the reviewed progression decision.",
                      );
                    }}
                  />
                )}
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}
