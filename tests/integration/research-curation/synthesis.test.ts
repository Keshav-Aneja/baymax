import test from "node:test";
import assert from "node:assert/strict";
import {
  CanonicalSynthesis,
  ResearchRun,
} from "@baymax/contracts/research-curation";
import { isolatedDatabase } from "../../support/persistence/database.fixture.ts";
import {
  prepareResearch,
  researchCall,
  researchToken,
} from "../../support/research-curation/fixture.ts";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";

test("verified source attribution flows into persisted synthesis and post-ranking with scoped reads", async (t) => {
  const url = await isolatedDatabase(t);
  let runtime = createRuntime(url),
    app = createServer(runtime, { userId: "u", userToken: researchToken });
  const otherRuntime = createRuntime(url),
    other = createServer(otherRuntime, {
      userId: "other",
      userToken: researchToken,
    });
  try {
    const run = await prepareResearch(app, {
      maxDocuments: 6,
      maxIterations: 3,
      maxTokens: 0,
      maxCostMicros: 0,
    });
    assert.equal(
      (await researchCall(app, "/research/runs/" + run.id + "/synthesis", {}))
        .statusCode,
      409,
    );
    assert.equal(
      (await researchCall(app, "/research/runs/" + run.id + "/investigate", {}))
        .statusCode,
      200,
    );
    assert.equal(
      (await researchCall(app, "/research/runs/" + run.id + "/evidence", {}))
        .statusCode,
      200,
    );
    const response = await researchCall(
      app,
      "/research/runs/" + run.id + "/synthesis",
      {},
    );
    assert.equal(response.statusCode, 200, response.body);
    const result = CanonicalSynthesis.parse(response.json());
    assert.equal(result.postRanking.stage, "post_research");
    assert.equal(result.reuseScope, "user:u");
    assert.ok(result.findings.length > 0);
    assert.ok(!result.findings.some((f) => f.kind === "consensus"));
    assert.equal(
      ResearchRun.array().parse(
        (await researchCall(app, "/research/runs")).json(),
      )[0]?.status,
      "checking_gaps",
    );
    assert.equal(
      (await researchCall(other, "/research/runs/" + run.id + "/synthesis"))
        .statusCode,
      404,
    );
    await app.close();
    await runtime.dispose();
    runtime = createRuntime(url);
    app = createServer(runtime, { userId: "u", userToken: researchToken });
    assert.deepEqual(
      CanonicalSynthesis.parse(
        (
          await researchCall(app, "/research/runs/" + run.id + "/synthesis", {})
        ).json(),
      ),
      result,
    );
  } finally {
    await app.close();
    await other.close();
    await runtime.dispose();
    await otherRuntime.dispose();
  }
});
