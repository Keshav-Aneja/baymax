import type {
  SessionSnapshot,
  SessionView,
} from "@baymax/contracts/learning-sessions";
import type { ValidatedUnit } from "../../shared/unit.policy.ts";
export function toSessionView(
  snapshot: SessionSnapshot,
  unit: ValidatedUnit,
): SessionView {
  return {
    id: snapshot.id,
    runId: snapshot.runId,
    unitId: snapshot.unitId,
    promise: unit.outcome,
    why: snapshot.why,
    scope: unit.scope,
    omissions: unit.omissions,
    minutes: unit.minutes,
    blocks: unit.blocks,
    question: unit.question,
  };
}
