import { Context, Effect, Layer } from "effect";
import {
  ProgressionApplyReceipt,
  ProgressionInput,
  type ProgressionApplyRequest,
} from "@baymax/contracts/learning-sessions/progression";
import { conflict, invalid, missing } from "../../shared/errors.ts";
import { attempt, now } from "../../shared/operation.ts";
import { recommendCurriculumProgression } from "./progression.policy.ts";
import {
  CurriculumProgressionAuthority,
  CurriculumProgressionStore,
} from "./progression.ports.ts";

const makeProgression = Effect.gen(function* () {
  const authority = yield* CurriculumProgressionAuthority;
  const store = yield* CurriculumProgressionStore;
  const read = (ownerId: string, curriculumId: string) =>
    Effect.gen(function* () {
      const at = yield* now;
      const raw = yield* authority.snapshot(ownerId, curriculumId, at);
      if (!raw) return yield* Effect.fail(missing("Curriculum not found"));
      const parsed = ProgressionInput.safeParse(raw);
      if (
        !parsed.success ||
        parsed.data.snapshot.ownerId !== ownerId ||
        parsed.data.snapshot.curriculumId !== curriculumId ||
        parsed.data.now !== at
      )
        return yield* Effect.fail(
          conflict("Progression authority binding mismatch"),
        );
      return yield* Effect.try({
        try: () => recommendCurriculumProgression(parsed.data),
        catch: () => invalid("Invalid current curriculum progression snapshot"),
      });
    });
  return {
    recommend: (ownerId: string, curriculumId: string) =>
      Effect.gen(function* () {
        const decision = yield* read(ownerId, curriculumId);
        return yield* attempt("progression.save", () =>
          store.saveDecision(decision),
        );
      }),
    apply: (
      ownerId: string,
      curriculumId: string,
      decisionId: string,
      request: ProgressionApplyRequest,
    ) =>
      Effect.gen(function* () {
        const saved = yield* attempt("progression.decision", () =>
          store.decision(ownerId, decisionId),
        );
        if (!saved || saved.curriculumId !== curriculumId)
          return yield* Effect.fail(missing("Progression decision not found"));
        if (saved.route === "pending" || saved.route === "complete")
          return yield* Effect.fail(
            conflict("This decision does not change the schedule"),
          );
        const applied = yield* attempt("progression.applied", () =>
          store.selectionForDecision(ownerId, decisionId),
        );
        if (
          applied &&
          applied.curriculumId === curriculumId &&
          applied.curriculumRevision === request.expectedRevision
        )
          return ProgressionApplyReceipt.parse({
            status: "applied",
            curriculumRevision: applied.curriculumRevision,
            decisionId,
          });

        const current = yield* read(ownerId, curriculumId);
        if (
          request.expectedRevision !== saved.curriculumRevision ||
          current.curriculumRevision !== request.expectedRevision ||
          current.decisionId !== saved.decisionId
        )
          return ProgressionApplyReceipt.parse({
            status: "stale",
            curriculumRevision: current.curriculumRevision,
          });
        return ProgressionApplyReceipt.parse(
          yield* authority.apply(ownerId, saved, request.expectedRevision),
        );
      }),
  };
});
export class CurriculumProgression extends Context.Tag(
  "@baymax/CurriculumProgression",
)<CurriculumProgression, Effect.Effect.Success<typeof makeProgression>>() {
  static readonly layer = Layer.effect(this, makeProgression);
}
