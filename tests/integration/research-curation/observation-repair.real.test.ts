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

const packetPath = process.env.BAYMAX_OBSERVED_RESEARCH_PACKET_PATH;
const ActualPacket = z.object({
  value: z.object({
    criteria: z.array(
      z.object({ run: z.object({ id: z.string().uuid() }).optional() }),
    ),
  }),
});

test(
  "actual routed provider runs cannot be repurposed as local criterion repair authority",
  { skip: !packetPath },
  async (t) => {
    assert.ok(packetPath);
    const packet = ActualPacket.parse(
      JSON.parse(await readFile(packetPath, "utf8")),
    );
    const ids = packet.value.criteria.flatMap((criterion) =>
      criterion.run ? [criterion.run.id] : [],
    );
    assert.ok(ids.length);
    const { isolatedDatabase } =
      await import("../../support/persistence/database.fixture.ts");
    const { createRuntime } =
      await import("../../../apps/backend/src/bootstrap/runtime.ts");
    const { createServer } =
      await import("../../../apps/backend/src/server.ts");
    const { researchCall, researchToken } =
      await import("../../support/research-curation/fixture.ts");
    const runtime = createRuntime(await isolatedDatabase(t));
    const app = createServer(runtime, {
      userId: "actual-provider-evaluation",
      userToken: researchToken,
    });
    try {
      const before = await researchCall(app, "/research/runs");
      assert.equal(before.statusCode, 200);
      for (const id of ids) {
        const response = await researchCall(
          app,
          "/research/runs/" + id + "/gaps/observation-preview",
          { maxFollowups: 2 },
        );
        assert.equal(response.statusCode, 404, response.body);
      }
      const after = await researchCall(app, "/research/runs");
      assert.equal(after.statusCode, 200);
      assert.deepEqual(after.json(), before.json());
      console.log(
        "Actual provider run identifiers rejected by local ledger:",
        ids.length,
      );
    } finally {
      await app.close();
      await runtime.dispose();
    }
  },
);
