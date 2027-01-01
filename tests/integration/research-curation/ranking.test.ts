import test from "node:test";
import assert from "node:assert/strict";
import { isolatedDatabase } from "../../support/persistence/database.fixture.ts";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";
import {
  LearningPlan,
  OpportunityBuildResult,
  Source,
} from "@baymax/contracts/knowledge-opportunities";
import {
  RankingResult,
  ResearchRun,
} from "@baymax/contracts/research-curation";
const token = "synthetic-research-token-00000000000";
const agent = "synthetic-research-agent-token-00000";
const at = "2027-01-01T00:00:00Z";

test("Layer 1 and 2 feed persistent explainable ranking, budget, idempotence and scoped lifecycle", async (t) => {
  const database = await isolatedDatabase(t);
  let runtime = createRuntime(database),
    app = createServer(runtime, {
      userId: "a",
      userToken: token,
      agentToken: agent,
    });
  const otherRuntime = createRuntime(database),
    other = createServer(otherRuntime, { userId: "b", userToken: token });
  const call = (url: string, payload?: object, auth = token, second = false) =>
    (second ? other : app).inject({
      url: "/api/v1" + url,
      method: payload ? "POST" : "GET",
      headers: { authorization: "Bearer " + auth },
      ...(payload ? { payload } : {}),
    });
  try {
    for (const id of ["consensus", "storage"]) {
      assert.equal(
        (await call("/topics", { id, label: id, kind: "concept" })).statusCode,
        201,
      );
      assert.equal(
        (
          await call("/events", {
            id: "interest-" + id,
            type: "preference.declared",
            topicId: id,
            value: "interested",
            occurredAt: at,
          })
        ).statusCode,
        201,
      );
    }
    const src = Source.parse(
      (
        await call("/knowledge/sources", {
          kind: "manual",
          name: "Research fixture",
          access: "private",
        })
      ).json(),
    );
    for (const id of ["consensus", "storage"])
      assert.equal(
        (
          await call("/knowledge/imports", {
            sourceId: src.id,
            document: {
              title: id + " primer",
              canonicalUrl: "https://example.org/" + id,
              type: "research_paper",
            },
          })
        ).statusCode,
        201,
      );
    const plan = LearningPlan.parse(
      (await call("/knowledge/learning/plan", { maxMinutes: 15 })).json(),
    );
    const built = OpportunityBuildResult.parse(
      (
        await call("/knowledge/opportunities/build", { planId: plan.id })
      ).json(),
    );
    assert.equal(built.opportunities.length, 2);
    const request = {
      mode: "mastery",
      maxRuns: 1,
      budget: {
        maxDocuments: 3,
        maxIterations: 1,
        maxTokens: 0,
        maxCostMicros: 0,
      },
    };
    assert.equal(
      (await call("/research/rank", request, agent)).statusCode,
      403,
    );
    const parallel = await Promise.all([
      call("/research/rank", request),
      call("/research/rank", request),
    ]);
    for (const response of parallel)
      assert.equal(response.statusCode, 200, response.body);
    const first = RankingResult.parse(parallel[0]?.json());
    const repeated = RankingResult.parse(parallel[1]?.json());
    assert.deepEqual(repeated, first);
    assert.equal(first.runs.length, 1);
    assert.equal(first.runs[0]?.status, "pending");
    assert.equal(first.batch.decisions.length, 2);
    assert.equal(first.batch.allocatedBudget.maxDocuments, 3);
    assert.equal(first.batch.profileVersion, plan.profileVersion);
    const id = first.runs[0]?.id;
    assert.ok(id);
    assert.deepEqual(
      (await call("/research/runs", undefined, token, true)).json(),
      [],
    );
    assert.equal(
      (await call("/research/runs/" + id + "/cancel", {}, token, true))
        .statusCode,
      404,
    );
    assert.equal(
      (await call("/research/runs/" + id + "/cancel", {}, agent)).statusCode,
      403,
    );
    await app.close();
    await runtime.dispose();
    runtime = createRuntime(database);
    app = createServer(runtime, {
      userId: "a",
      userToken: token,
      agentToken: agent,
    });
    assert.equal(
      ResearchRun.array().parse((await call("/research/runs")).json())[0]?.id,
      id,
    );
    await call("/events", {
      id: "exclude",
      type: "preference.declared",
      topicId: first.runs[0]?.opportunity.topicIds[0],
      value: "excluded",
      occurredAt: at,
    });
    const second = RankingResult.parse(
      (await call("/research/rank", request)).json(),
    );
    assert.equal(
      second.batch.decisions.find(
        (d) => d.opportunityId === first.runs[0]?.opportunity.id,
      )?.decision,
      "reject",
    );
    assert.equal(
      ResearchRun.parse(
        (await call("/research/runs/" + id + "/cancel", {})).json(),
      ).status,
      "cancelled",
    );
  } finally {
    await app.close();
    await other.close();
    await runtime.dispose();
    await otherRuntime.dispose();
  }
});
