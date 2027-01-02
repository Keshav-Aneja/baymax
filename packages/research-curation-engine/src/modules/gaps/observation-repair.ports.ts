import { Context, type Effect } from "effect";
import type {
  ObservationLocalRepair,
  ObservationRepairInput,
  ObservationRepairOutcome,
  ObservationRepairReceipt,
} from "@baymax/contracts/research-curation/observation-repair";
import type { ResearchError } from "../../shared/errors.ts";

/**
 * Composition adapter to the same run, lease, criterion and budget ledger
 * already used by fixed repair. Do not construct a second spending ledger.
 */
export class ObservationRepairAuthority extends Context.Tag(
  "@baymax/ObservationRepairAuthority",
)<
  ObservationRepairAuthority,
  {
    snapshot(
      ownerId: string,
      runId: string,
      criterionId: string,
      at: string,
    ): Effect.Effect<ObservationRepairInput | undefined, ResearchError>;
    // Atomic compare of owner, run revision, current lease, criterion, action
    // key, one-substitution limit and remaining existing repair allowance.
    reserve(
      decision: ObservationLocalRepair,
    ): Effect.Effect<
      | { status: "reserved"; reservationId: string }
      | { status: "settled"; receipt: ObservationRepairReceipt }
      | { status: "unavailable" },
      ResearchError
    >;
    // Only the exact reserved local action. Never dispatch external calls here.
    // Recheck current evidence/rights and route candidate evidence through the
    // existing criterion verifier; no unsupported claim may be marked gained.
    executeAndVerify(
      decision: ObservationLocalRepair,
      reservationId: string,
    ): Effect.Effect<ObservationRepairOutcome, ResearchError>;
    // Atomic settlement of result and existing ledger, rejecting stale leases.
    settle(
      decision: ObservationLocalRepair,
      reservationId: string,
      result: ObservationRepairOutcome,
    ): Effect.Effect<ObservationRepairReceipt, ResearchError>;
  }
>() {}
