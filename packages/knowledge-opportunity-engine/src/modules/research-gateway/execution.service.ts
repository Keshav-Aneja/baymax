import { randomUUID } from "node:crypto";
import { Effect } from "effect";
import type {
  ToolExecution,
  ToolProvider,
  GatewayCapability,
} from "@baymax/contracts/knowledge-opportunities";
import type { GatewayLedger } from "../../ports/research-gateway.ts";
import type { OpportunityError } from "../../shared/errors.ts";
import { attempt, now } from "../../shared/operation.ts";
type ReservationPolicy = Pick<
  GatewayCapability,
  "enabled" | "dailyLimit" | "monthlyLimit" | "minimumIntervalMs"
>;
export interface ReservedOutcome<A> {
  execution: ToolExecution;
  value?: A;
}
export function runReservedExecution<A>(
  ledger: GatewayLedger,
  userId: string,
  provider: ToolProvider,
  policy: ReservationPolicy,
  work: (
    reservation: ToolExecution,
  ) => Effect.Effect<ReservedOutcome<A>, OpportunityError>,
  executionId?: string,
) {
  return Effect.gen(function* () {
    const startedAt = yield* now;
    const request: ToolExecution = {
      id: executionId ?? randomUUID(),
      userId,
      provider,
      status: "reserved",
      startedAt,
      reserved: true,
      resultCount: 0,
      documentIds: [],
      inserted: 0,
      revised: 0,
      unchanged: 0,
    };
    const reservation = yield* attempt("tool.reserve", () =>
      ledger.reserve(request, policy),
    );
    if (!reservation.reserved)
      return { execution: reservation } satisfies ReservedOutcome<A>;
    const outcome = yield* work(reservation).pipe(
      Effect.catchAll(() =>
        Effect.map(
          now,
          (finishedAt) =>
            ({
              execution: {
                ...reservation,
                status: "failed",
                reason: "storage",
                finishedAt,
              },
            }) satisfies ReservedOutcome<A>,
        ),
      ),
      Effect.onInterrupt(() =>
        Effect.flatMap(now, (finishedAt) =>
          attempt("tool.interrupted", () =>
            ledger.finish({
              ...reservation,
              status: "failed",
              reason: "interrupted",
              finishedAt,
            }),
          ),
        ).pipe(Effect.ignore),
      ),
    );
    yield* attempt("tool.finish", () => ledger.finish(outcome.execution));
    return outcome;
  });
}
