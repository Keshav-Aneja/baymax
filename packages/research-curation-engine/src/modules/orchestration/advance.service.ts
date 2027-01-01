import { Effect } from "effect";
import type { ResearchCycleRequest } from "@baymax/contracts/research-curation";
import { ResearchStore } from "../../ports/repository.ts";
import { InvestigationEngine } from "../research/investigation.service.ts";
import { EvidenceEngine } from "../evidence/evidence.service.ts";
import { SynthesisEngine } from "../synthesis/synthesis.service.ts";
import { GapResolution } from "../gaps/gap-resolution.service.ts";
import { attempt } from "../../shared/operation.ts";
import { missing, conflict } from "../research/investigation-state.service.ts";
import { isTerminal } from "../runs/run.policy.ts";

export function advanceResearch(
  userId: string,
  runId: string,
  request: ResearchCycleRequest,
) {
  return Effect.gen(function* () {
    const store = yield* ResearchStore;
    const investigation = yield* InvestigationEngine,
      evidence = yield* EvidenceEngine,
      synthesis = yield* SynthesisEngine,
      gaps = yield* GapResolution;
    for (let round = 0; round < 7; round++) {
      const run = yield* attempt("cycle.load-run", () =>
        store.findRun(userId, runId),
      );
      if (!run) return yield* Effect.fail(missing());
      if (
        isTerminal(run.status) ||
        run.status === "curating" ||
        run.status === "validating"
      )
        return run;
      if (["pending", "planning", "retrieving"].includes(run.status))
        yield* investigation.execute(userId, runId, {
          useModel: request.useModel,
        });
      else if (run.status === "analyzing" || run.status === "verifying")
        yield* evidence.evaluate(userId, runId, { useModel: request.useModel });
      else if (run.status === "synthesizing")
        yield* synthesis.build(userId, runId, { useModel: request.useModel });
      else if (run.status === "checking_gaps")
        yield* gaps.resolve(userId, runId, {
          maxFollowups: 3,
          minimumPriority: 0.2,
        });
      else return yield* Effect.fail(conflict("Unhandled research stage"));
    }
    return yield* Effect.fail(
      conflict("Research stage progression limit reached"),
    );
  });
}
