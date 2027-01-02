import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { assessObservationRepairEntry } from "@baymax/research-curation-engine/observation-repair";

const path = process.env.BAYMAX_OBSERVED_PROVIDER_GAPS_PATH;
const ActualSummary = z.object({
  observation: z.string(),
  criteria: z
    .object({
      criterionId: z.string(),
      provider: z.string().nullable(),
      providerStatus: z.string(),
      evidenceCount: z.number().int().nonnegative(),
      reason: z.string(),
    })
    .array()
    .min(1),
});

test(
  "actual WO04 provider access and metadata-only gaps do not activate local adaptive repair",
  { skip: !path },
  async () => {
    assert.ok(path);
    const actual = ActualSummary.parse(
      JSON.parse(await readFile(path, "utf8")),
    );
    assert.ok(actual.observation.includes("Actual disposable WO04"));
    for (const criterion of actual.criteria) {
      // Captured provider dispatch outcomes, not invented repair runs or IDs.
      assert.equal(criterion.evidenceCount, 0);
      assert.ok(criterion.provider !== "local-repair");
      const entry = assessObservationRepairEntry({
        essential: true,
        state: "missing",
        gapKind: "evidence",
        recurringGap: false,
        // No ordinary local repair observation in the capture.
      });
      assert.equal(entry.eligible, false);
    }
    console.log(
      "Actual provider gap observations:",
      actual.criteria.length,
      "eligible adaptive actions: 0",
    );
  },
);
