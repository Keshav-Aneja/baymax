import type {
  SessionSnapshot,
  SessionEvent,
} from "@baymax/contracts/learning-sessions";
/** A fresh check on the same assessed outcome is a transfer *attempt*, not evidence of success. */
export function isTransferAttempt(
  session: SessionSnapshot,
  sessions: readonly SessionSnapshot[],
  events: readonly SessionEvent[],
) {
  const answered = new Set(
    events.filter((e) => e.kind === "result").map((e) => e.sessionId),
  );
  return (
    sessions.some(
      (s) =>
        s.id !== session.id &&
        s.objectiveKey === session.objectiveKey &&
        s.questionId !== session.questionId &&
        answered.has(s.id),
    ) &&
    !sessions.some(
      (s) => s.questionId === session.questionId && answered.has(s.id),
    )
  );
}
