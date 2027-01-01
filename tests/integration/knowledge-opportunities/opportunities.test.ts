import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  LearningPlan,
  OpportunityBuildResult,
  KnowledgeOpportunity,
  Source,
} from "@baymax/contracts/knowledge-opportunities";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";
const token = "synthetic-opportunity-bank-token-000000";
const at = "2027-01-01T00:00:00Z";
test("qualified opportunities persist, retain provenance, enforce current eligibility and edition lifecycle", async () => {
  const dir = mkdtempSync(join(tmpdir(), "baymax-bank-")),
    path = join(dir, "db.sqlite");
  const runtime = createRuntime(path),
    otherRuntime = createRuntime(path),
    app = createServer(runtime, { userId: "a", userToken: token }),
    other = createServer(otherRuntime, { userId: "b", userToken: token });
  const call = (url: string, payload?: object, second = false) =>
    (second ? other : app).inject({
      url: "/api/v1" + url,
      method: payload ? "POST" : "GET",
      headers: { authorization: "Bearer " + token },
      ...(payload ? { payload } : {}),
    });
  const base = "/knowledge/opportunities";
  try {
    for (const [id, label] of [
      ["consensus", "Consensus"],
      ["storage", "Storage"],
    ]) {
      assert.equal(
        (await call("/topics", { id, label, kind: "concept" })).statusCode,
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
    const source = Source.parse(
      (
        await call("/knowledge/sources", {
          kind: "manual",
          name: "Private papers",
          access: "private",
        })
      ).json(),
    );
    const ids: string[] = [];
    for (const title of [
      "Consensus implementation",
      "Storage implementation",
      "Unrelated article",
    ]) {
      const res = await call("/knowledge/imports", {
        sourceId: source.id,
        document: {
          title,
          canonicalUrl: "https://example.org/" + title.replaceAll(" ", "-"),
          type: "research_paper",
        },
      });
      assert.equal(res.statusCode, 201);
      ids.push(res.json().documentId);
    }
    const plan = LearningPlan.parse(
      (await call("/knowledge/learning/plan", { maxMinutes: 15 })).json(),
    );
    const built = OpportunityBuildResult.parse(
      (await call(base + "/build", { planId: plan.id })).json(),
    );
    assert.equal(built.opportunities.length, 2);
    assert.ok(
      built.opportunities.every(
        (o) => o.status === "qualified" && o.candidates.length === 1,
      ),
    );
    const first = built.opportunities.find((o) =>
      o.topicIds.includes("consensus"),
    )!;
    const second = built.opportunities.find((o) =>
      o.topicIds.includes("storage"),
    )!;
    assert.equal(first.candidates[0]?.sourceIds[0], source.id);
    assert.equal(first.candidateDocumentIds[0], ids[0]);
    const zero = OpportunityBuildResult.parse(
      (await call(base + "/build", { planId: plan.id, maxQueries: 0 })).json(),
    );
    assert.equal(zero.queries, 0);
    assert.equal(
      zero.opportunities.find((o) => o.id === first.id)?.status,
      "qualified",
    );
    assert.equal(
      (
        await call(base + "/transition", {
          id: first.id,
          status: "selected",
          maxMinutes: 6,
        })
      ).statusCode,
      200,
    );
    assert.equal(
      (
        await call(base + "/transition", {
          id: second.id,
          status: "selected",
          maxMinutes: 6,
        })
      ).statusCode,
      400,
    );
    assert.equal(
      (await call(base + "/transition", { id: first.id, status: "consumed" }))
        .statusCode,
      200,
    );
    assert.equal(
      (await call(base + "/transition", { id: first.id, status: "selected" }))
        .statusCode,
      400,
    );
    assert.equal(
      (
        await call(
          base + "/transition",
          { id: second.id, status: "selected" },
          true,
        )
      ).statusCode,
      404,
    );
    assert.deepEqual((await call(base, undefined, true)).json(), []);
    assert.equal(
      (
        await call("/events", {
          id: "exclude-storage",
          type: "preference.declared",
          topicId: "storage",
          value: "excluded",
          occurredAt: at,
        })
      ).statusCode,
      201,
    );
    assert.equal(
      (
        await call(base + "/transition", {
          id: second.id,
          status: "selected",
          maxMinutes: 15,
        })
      ).statusCode,
      400,
    );
    assert.equal(
      KnowledgeOpportunity.array().parse(
        (await call(base + "/qualified")).json(),
      ).length,
      0,
    );
    assert.equal(
      (await call(base + "/build", { planId: plan.id })).statusCode,
      409,
    );
  } finally {
    await app.close();
    await other.close();
    await runtime.dispose();
    await otherRuntime.dispose();
    rmSync(dir, { recursive: true, force: true });
  }
});
