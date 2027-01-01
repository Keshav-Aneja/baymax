import { Context, Effect, Layer } from "effect";
import { Repository } from "../../../ports/repository.ts";
import type {
  Actor,
  IntelligenceEvent,
} from "@baymax/contracts/user-preference-engine";
import { recordEvent } from "./record-event.ts";
import { attempt, withTime } from "../../../shared/application/operation.ts";
const makeEvents = Effect.gen(function* () {
  const repository = yield* Repository;
  return {
    record: (userId: string, actor: Actor, event: IntelligenceEvent) =>
      withTime("events.record", (at) =>
        recordEvent(repository, { userId, actor, event, at }),
      ),
    evidence: (userId: string, limit = 100) =>
      attempt("events.evidence", () => repository.evidence(userId, limit)),
    find: (userId: string, id: string) =>
      attempt("events.find", () => repository.findEvidence(userId, id)),
  };
});
export class Events extends Context.Tag("@baymax/Events")<
  Events,
  Effect.Effect.Success<typeof makeEvents>
>() {
  static readonly layer = Layer.effect(this, makeEvents);
}
