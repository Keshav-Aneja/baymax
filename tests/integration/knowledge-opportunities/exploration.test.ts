import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ExplorationHypothesis } from "@baymax/contracts/knowledge-opportunities";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";
const token = "synthetic-exploration-token-00000000000",
  at = "2027-01-01T00:00:00Z";
test("exploration proposals respect profile budget, persist feedback and stay separate from preferences", async () => {
  const dir = mkdtempSync(join(tmpdir(), "baymax-curiosity-")),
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
  const base = "/knowledge/exploration";
  try {
    for (const [id, label] of [
      ["replication", "Replication"],
      ["nature", "Collective behaviour"],
    ])
      assert.equal(
        (await call("/topics", { id, label, kind: "concept" })).statusCode,
        201,
      );
    for (const event of [
      {
        id: "interest",
        occurredAt: at,
        type: "preference.declared",
        topicId: "replication",
        value: "interested",
      },
      {
        id: "budget",
        occurredAt: at,
        type: "exploration.budget",
        percent: 20,
        editionSize: 5,
      },
      {
        id: "relation",
        occurredAt: at,
        type: "exploration.linked",
        fromTopicId: "replication",
        toTopicId: "nature",
        reason: "Potential shared principle",
      },
    ])
      assert.equal((await call("/events", event)).statusCode, 201);
    const before = (await call("/context")).json().profile.version;
    const proposed = ExplorationHypothesis.array().parse(
      (await call(base + "/generate", { maxMinutes: 15 })).json(),
    );
    assert.equal(proposed.length, 1);
    assert.equal(proposed[0]?.kind, "cross-domain");
    assert.equal(proposed[0]?.verification, "unverified");
    assert.equal(
      ExplorationHypothesis.array().parse(
        (await call(base + "/generate", { maxMinutes: 15 })).json(),
      )[0]?.id,
      proposed[0]?.id,
    );
    assert.equal(
      (
        await call(
          base + "/feedback",
          { hypothesisId: proposed[0]?.id, rating: "dismissed" },
          true,
        )
      ).statusCode,
      404,
    );
    assert.equal(
      (
        await call(base + "/feedback", {
          hypothesisId: proposed[0]?.id,
          rating: "dismissed",
        })
      ).statusCode,
      200,
    );
    assert.equal(
      (await call(base + "/generate", { maxMinutes: 15 })).json().length,
      0,
    );
    assert.equal((await call("/context")).json().profile.version, before);
    assert.equal(
      (await call(base + "/hypotheses", undefined, true)).json().length,
      0,
    );
  } finally {
    await app.close();
    await other.close();
    await runtime.dispose();
    await otherRuntime.dispose();
    rmSync(dir, { recursive: true, force: true });
  }
});
