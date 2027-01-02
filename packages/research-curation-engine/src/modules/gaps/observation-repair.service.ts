import { Context, Effect, Layer } from "effect";
import {
  ObservationRepairInput,
  ObservationRepairOutcome,
  ObservationRepairReceipt,
  type ObservationRepairDecision,
} from "@baymax/contracts/research-curation/observation-repair";
import { ResearchError } from "../../shared/errors.ts";
import { now } from "../../shared/operation.ts";
import { chooseObservationGuidedRepair } from "./observation-repair.policy.ts";
import { ObservationRepairAuthority } from "./observation-repair.ports.ts";

const conflict = (message: string) =>
  new ResearchError({ kind: "Conflict", message });
const makeRepair = Effect.gen(function* () {
  const authority = yield* ObservationRepairAuthority;
  return {
    repair: (ownerId: string, runId: string, criterionId: string) =>
      Effect.gen(function* () {
        const at = yield* now;
        const raw = yield* authority.snapshot(ownerId, runId, criterionId, at);
        if (!raw)
          return yield* Effect.fail(
            new ResearchError({
              kind: "NotFound",
              message: "Current criterion repair not found",
            }),
          );
        const input = ObservationRepairInput.safeParse(raw);
        if (
          !input.success ||
          input.data.ownerId !== ownerId ||
          input.data.runId !== runId ||
          input.data.criterionId !== criterionId ||
          input.data.now !== at
        )
          return yield* Effect.fail(
            conflict("Repair authority binding mismatch"),
          );
        const decision = chooseObservationGuidedRepair(input.data);
        if (decision.kind === "stop" || decision.kind === "request-approval")
          return { status: "decision" as const, decision };
        const reserved = yield* authority.reserve(decision);
        if (reserved.status === "unavailable")
          return yield* Effect.fail(
            conflict(
              "The local repair is no longer eligible or reserved by another worker",
            ),
          );
        if (reserved.status === "settled") {
          const receipt = ObservationRepairReceipt.parse(reserved.receipt);
          if (receipt.decision.actionKey !== decision.actionKey)
            return yield* Effect.fail(
              conflict("Repair receipt belongs to another action"),
            );
          return { status: "settled" as const, receipt };
        }
        const result = yield* Effect.either(
          authority.executeAndVerify(decision, reserved.reservationId),
        );
        const outcome =
          result._tag === "Right"
            ? ObservationRepairOutcome.safeParse(result.right)
            : undefined;
        // Local reservation is pessimistically consumed on a failed or malformed
        // result. Do not reward a response with a mismatching action or stale proof.
        const checked =
          outcome?.success && outcome.data.actionKey === decision.actionKey
            ? outcome.data
            : ObservationRepairOutcome.parse({
                actionKey: decision.actionKey,
                state: "missing",
                verifiedEvidenceIds: [],
                consumedLocalReads: 1,
                failure: "failed",
              });
        const receipt = ObservationRepairReceipt.parse(
          yield* authority.settle(decision, reserved.reservationId, checked),
        );
        if (receipt.decision.actionKey !== decision.actionKey)
          return yield* Effect.fail(
            conflict("Repair settlement belongs to another action"),
          );
        return { status: "settled" as const, receipt };
      }),
  };
});

export type ObservationRepairResult =
  | { status: "decision"; decision: ObservationRepairDecision }
  | { status: "settled"; receipt: ObservationRepairReceipt };

export class ObservationGuidedRepair extends Context.Tag(
  "@baymax/ObservationGuidedRepair",
)<ObservationGuidedRepair, Effect.Effect.Success<typeof makeRepair>>() {
  static readonly layer = Layer.effect(this, makeRepair);
}
