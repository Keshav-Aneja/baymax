import { Context, Effect, Layer } from "effect";
import {
  LearningOffer,
  SessionView,
  type NextRequest,
  type OpenSessionRequest,
  type SessionEventInput,
  type SessionEvent,
  type SessionSnapshot,
  type ResultReceipt,
} from "@baymax/contracts/learning-sessions";
import { LearningSessionStore } from "../../ports/repository.ts";
import {
  MaterialAuthority,
  LearningSessionMode,
  SessionAuthority,
  type ValidatedUnit,
} from "../../ports/authority.ts";
import { attempt, now } from "../../shared/operation.ts";
import { conflict, missing } from "../../shared/errors.ts";
import { key } from "../../shared/identity.policy.ts";
import { recommend, objectiveKey } from "./recommendation.policy.ts";
import { isTransferAttempt } from "./transfer.policy.ts";
import { toSessionView } from "./session.mappers.ts";

function matches(snapshot: SessionSnapshot, unit: ValidatedUnit) {
  return (
    snapshot.runId === unit.runId &&
    snapshot.unitId === unit.unitId &&
    snapshot.contentRevision === unit.contentRevision &&
    snapshot.materialId === unit.material.material.id &&
    snapshot.materialRevision === unit.material.material.revision &&
    snapshot.questionId === unit.question.id &&
    snapshot.questionRevision === unit.material.questionRevision &&
    snapshot.profileVersion === unit.profileVersion
  );
}
function eventMatch(
  prior: SessionEvent,
  input: SessionEventInput,
  sessionId: string,
) {
  return (
    prior.sessionId === sessionId &&
    prior.kind === input.kind &&
    (prior.kind !== "feedback" ||
      (input.kind === "feedback" && prior.value === input.value))
  );
}
const makeSessions = Effect.gen(function* () {
  const store = yield* LearningSessionStore,
    authority = yield* SessionAuthority,
    learner = yield* MaterialAuthority,
    enabled = yield* LearningSessionMode;
  const history = (ownerId: string) =>
    attempt("sessions.history", async () => ({
      sessions: await store.sessions(ownerId, 250),
      events: await store.recentEvents(ownerId, 1000),
    }));
  const checked = (ownerId: string, snapshot: SessionSnapshot) =>
    Effect.gen(function* () {
      const context = yield* learner.context(ownerId);
      if (context.profile.version !== snapshot.profileVersion)
        return yield* Effect.fail(
          conflict("Learner context changed; request a fresh lesson"),
        );
      const unit = yield* authority.validate(
        ownerId,
        snapshot.runId,
        snapshot.unitId,
      );
      if (!unit || !matches(snapshot, unit))
        return yield* Effect.fail(
          conflict("The approved content or check is no longer current"),
        );
      return SessionView.parse(toSessionView(snapshot, unit));
    });
  return {
    capability: () => Effect.succeed({ enabled }),
    next: (ownerId: string, request: NextRequest) =>
      Effect.gen(function* () {
        if (!enabled)
          return LearningOffer.parse({
            kind: "unavailable",
            reason: "Learning sessions are disabled",
            nextAction: "replan",
          });
        const context = yield* learner.context(ownerId),
          available = yield* authority.available(ownerId),
          prior = yield* history(ownerId),
          at = yield* now;
        const choice = recommend(
          available.units,
          context,
          prior.sessions,
          prior.events,
          request,
          at,
        );
        if (choice.offer.kind === "unavailable" && !available.units.length) {
          const first = available.blocked.find((h) => h.status === "blocked");
          if (first?.status === "blocked")
            return LearningOffer.parse({
              kind: "unavailable",
              reason: "No reviewed current unit: " + first.reason,
              nextAction: first.nextAction,
            });
        }
        return LearningOffer.parse(choice.offer);
      }),
    open: (ownerId: string, request: OpenSessionRequest) =>
      Effect.gen(function* () {
        if (!enabled)
          return yield* Effect.fail(conflict("Learning sessions are disabled"));
        const prior = yield* attempt("session.existing", () =>
          store.findSession(ownerId, request.id),
        );
        if (prior) {
          if (prior.runId !== request.runId || prior.unitId !== request.unitId)
            return yield* Effect.fail(
              conflict("Session ID already binds another lesson"),
            );
          return yield* checked(ownerId, prior);
        }
        const context = yield* learner.context(ownerId),
          unit = yield* authority.validate(
            ownerId,
            request.runId,
            request.unitId,
          );
        const at = yield* now;
        if (!unit || unit.profileVersion !== context.profile.version)
          return yield* Effect.fail(
            conflict("Offer is stale or missing reviewed content"),
          );
        const past = yield* history(ownerId);
        const selection = recommend(
          [unit],
          context,
          past.sessions,
          past.events,
          { maxMinutes: context.effective.learningBudgetMinutes ?? 180 },
          at,
        );
        if (unit.minutes > (context.effective.learningBudgetMinutes ?? 180))
          return yield* Effect.fail(
            conflict("Lesson no longer fits the learning budget"),
          );
        const snapshot: SessionSnapshot = {
          id: request.id,
          ownerId,
          runId: unit.runId,
          unitId: unit.unitId,
          materialId: unit.material.material.id,
          materialRevision: unit.material.material.revision,
          contentRevision: unit.contentRevision,
          profileVersion: context.profile.version,
          questionId: unit.question.id,
          questionRevision: unit.material.questionRevision,
          conceptId: unit.material.material.conceptId,
          objectiveKey: objectiveKey(unit),
          minutes: unit.minutes,
          level: unit.material.material.level,
          criterionIds: unit.criterionIds,
          why:
            selection.offer.kind === "offer"
              ? selection.offer.why
              : "Explicitly selected a currently reviewed lesson",
          scope: unit.scope,
          createdAt: at,
        };
        const saved = yield* attempt("session.save", () =>
          store.transaction(async (tx) => {
            const existing = await tx.findSession(ownerId, request.id);
            if (existing) {
              if (!matches(existing, unit))
                throw conflict("Concurrent session ID differs");
              return existing;
            }
            await tx.saveSession(snapshot);
            return snapshot;
          }),
        );
        return yield* checked(ownerId, saved);
      }),
    event: (ownerId: string, sessionId: string, input: SessionEventInput) =>
      Effect.gen(function* () {
        const at = yield* now;
        return yield* attempt("session.event", () =>
          store.transaction(async (tx) => {
            const prior = await tx.event(ownerId, input.id);
            if (prior) {
              if (!eventMatch(prior, input, sessionId))
                throw conflict("Session event ID reused with changed contents");
              return { id: prior.id, duplicate: true };
            }
            if (!(await tx.findSession(ownerId, sessionId)))
              throw missing("Learning session not found");
            await tx.saveEvent({
              ...input,
              ownerId,
              sessionId,
              recordedAt: at,
            });
            return { id: input.id, duplicate: false };
          }),
        );
      }),
    result: (ownerId: string, sessionId: string, eventId: string) =>
      Effect.gen(function* () {
        const asReceipt = (
          event: Extract<SessionEvent, { kind: "result" }>,
          duplicate: boolean,
        ): ResultReceipt => ({
          id: event.id,
          eventId: event.eventId,
          duplicate,
          nextAction: "replan",
          profileVersion: event.profileVersion,
        });
        const prior = yield* attempt("session.result-existing", () =>
          store.resultForAssessment(ownerId, eventId),
        );
        if (prior) {
          if (prior.kind !== "result" || prior.sessionId !== sessionId)
            return yield* Effect.fail(
              conflict("Assessment event already belongs to another session"),
            );
          return asReceipt(prior, true);
        }
        const session = yield* attempt("session.result-binding", () =>
          store.findSession(ownerId, sessionId),
        );
        if (!session)
          return yield* Effect.fail(missing("Learning session not found"));
        const evidence = yield* learner.assessmentEvidence(ownerId, eventId);
        if (
          !evidence ||
          evidence.userId !== ownerId ||
          evidence.actor !== "user" ||
          evidence.event.type !== "assessment.answered" ||
          evidence.event.questionId !== session.questionId ||
          Date.parse(evidence.recordedAt) < Date.parse(session.createdAt) ||
          evidence.outcome !== "applied"
        )
          return yield* Effect.fail(
            conflict("No committed assessment matches this original session"),
          );
        const at = yield* now;
        const result: Extract<SessionEvent, { kind: "result" }> = {
          id: key("session-result", [ownerId, eventId]),
          ownerId,
          sessionId,
          kind: "result",
          eventId,
          recordedAt: at,
          profileVersion: evidence.profileVersion,
          transfer: false,
        };
        return yield* attempt("session.link-result", () =>
          store.transaction(async (tx) => {
            const existing = await tx.resultForAssessment(ownerId, eventId);
            if (existing) {
              if (
                existing.kind !== "result" ||
                existing.sessionId !== sessionId
              )
                throw conflict("Assessment event already linked elsewhere");
              return asReceipt(existing, true);
            }
            if (
              (await tx.events(ownerId, sessionId)).some(
                (e) => e.kind === "result",
              )
            )
              throw conflict(
                "This session already has an associated assessment",
              );
            const recorded = {
              ...result,
              transfer: isTransferAttempt(
                session,
                await tx.sessions(ownerId, 250),
                await tx.recentEvents(ownerId, 1000),
              ),
            };
            await tx.saveEvent(recorded);
            return asReceipt(recorded, false);
          }),
        );
      }),
  };
});
export class Sessions extends Context.Tag("@baymax/LearningSessions")<
  Sessions,
  Effect.Effect.Success<typeof makeSessions>
>() {
  static readonly layer = Layer.effect(this, makeSessions);
}
