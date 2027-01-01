import test from "node:test";
import assert from "node:assert/strict";
import {
  KnowledgePackage,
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

for (const maxMinutes of [1, 30])
  test(
    "curation respects the learning budget and preserves scoped evidence: " +
      maxMinutes,
    async (t) => {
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
        const prefix = "/research/runs/" + run.id;
        for (const step of ["investigate", "evidence", "synthesis", "gaps"]) {
          const result = await researchCall(app, prefix + "/" + step, {});
          assert.equal(result.statusCode, 200, result.body);
        }
        const request = { runIds: [run.id], maxMinutes };
        const result = await researchCall(app, "/research/curate", request);
        assert.equal(result.statusCode, 200, result.body);
        const value = KnowledgePackage.parse(result.json());
        assert.equal(value.quality, maxMinutes === 1 ? "blocked" : "qualified");
        assert.ok(value.estimatedMinutes <= maxMinutes);
        assert.equal(
          value.estimatedMinutes,
          value.sequence.reduce((sum, item) => sum + item.estimatedMinutes, 0),
        );
        assert.deepEqual(value.researchRunIds, [run.id]);
        assert.equal(value.profileVersion, run.profileVersion);
        if (maxMinutes === 30) {
          assert.ok(value.sequence.length > 0);
          assert.ok(
            value.sequence.every(
              (item) =>
                item.passages.length &&
                item.evidence.length &&
                item.claims.length &&
                item.atom.epistemicStatus === "source-reported",
            ),
          );
        } else assert.equal(value.sequence.length, 0);
        assert.equal(
          (await researchCall(other, prefix + "/package")).statusCode,
          404,
        );
        const current = ResearchRun.array()
          .parse((await researchCall(app, "/research/runs")).json())
          .find((item) => item.id === run.id);
        assert.equal(
          current?.status,
          maxMinutes === 1 ? "blocked" : "completed",
        );
        await app.close();
        await runtime.dispose();
        runtime = createRuntime(url);
        app = createServer(runtime, { userId: "u", userToken: researchToken });
        assert.deepEqual(
          KnowledgePackage.parse(
            (await researchCall(app, prefix + "/package")).json(),
          ),
          value,
        );
        assert.deepEqual(
          KnowledgePackage.parse(
            (await researchCall(app, "/research/curate", request)).json(),
          ),
          value,
        );
      } finally {
        await app.close();
        await runtime.dispose();
        await other.close();
        await otherRuntime.dispose();
      }
    },
  );
