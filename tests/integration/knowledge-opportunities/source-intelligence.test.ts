import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  Source,
  SourceCandidate,
  SourceEvaluation,
} from "@baymax/contracts/knowledge-opportunities";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";
const token = "synthetic-source-intelligence-token-00000000";
test("discover, evaluate, trial and pause; private source evidence stays isolated", async () => {
  const dir = mkdtempSync(join(tmpdir(), "baymax-source-eval-")),
    path = join(dir, "db.sqlite");
  const a = createRuntime(path),
    b = createRuntime(path),
    app = createServer(a, { userId: "a", userToken: token }),
    other = createServer(b, { userId: "b", userToken: token });
  const call = (url: string, body?: object, second = false) =>
    (second ? other : app).inject({
      url: "/api/v1/knowledge" + url,
      method: body ? "POST" : "GET",
      headers: { authorization: "Bearer " + token },
      ...(body ? { payload: body } : {}),
    });
  const base = "/source-intelligence";
  try {
    const source = Source.parse(
      (
        await call("/sources", {
          kind: "manual",
          name: "Private fixture",
          access: "private",
        })
      ).json(),
    );
    assert.equal(
      (
        await call("/imports", {
          sourceId: source.id,
          document: {
            title: "Reliable consensus",
            canonicalUrl: "https://origin.example/a",
            type: "article",
            references: ["https://reference.example/paper"],
          },
        })
      ).statusCode,
      201,
    );
    const evaluation = SourceEvaluation.parse(
      (
        await call(base + "/evaluate", {
          sourceId: source.id,
          topic: "consensus",
        })
      ).json(),
    );
    assert.equal(evaluation.relevantDocuments, 1);
    const [candidate] = SourceCandidate.array().parse(
      (await call(base + "/discover", {})).json(),
    );
    assert.equal(candidate?.origin, "https://reference.example");
    assert.equal((await call(base + "/discover", {}, true)).json().length, 0);
    assert.equal(
      (
        await call(
          base + "/evaluate",
          { sourceId: source.id, topic: "consensus" },
          true,
        )
      ).statusCode,
      404,
    );
    const definition = {
      kind: "rss",
      name: "Reference feed",
      endpoint: "https://reference.example/feed",
      access: "public",
    };
    const feed = Source.parse((await call("/sources", definition)).json());
    await call("/sources", definition, true);
    assert.equal(
      (
        await call(base + "/decide", {
          candidateId: candidate?.id,
          status: "active",
          sourceId: feed.id,
        })
      ).statusCode,
      400,
    );
    assert.equal(
      SourceCandidate.parse(
        (
          await call(base + "/decide", {
            candidateId: candidate?.id,
            status: "trial",
            sourceId: feed.id,
          })
        ).json(),
      ).status,
      "trial",
    );
    assert.equal(
      SourceCandidate.parse(
        (
          await call(base + "/decide", {
            candidateId: candidate?.id,
            status: "paused",
          })
        ).json(),
      ).status,
      "paused",
    );
    assert.equal(
      (await call("/sources/" + feed.id + "/sync", {})).statusCode,
      400,
    );
    assert.equal(
      Source.array()
        .parse((await call("/sources", undefined, true)).json())
        .find((s) => s.id === feed.id)?.status,
      "active",
    );
    assert.equal(
      SourceCandidate.array().parse(
        (await call(base + "/discover", {})).json(),
      )[0]?.status,
      "paused",
    );
    assert.equal(
      SourceEvaluation.array().parse((await call(base + "/evaluations")).json())
        .length,
      1,
    );
  } finally {
    await app.close();
    await other.close();
    await a.dispose();
    await b.dispose();
    rmSync(dir, { recursive: true, force: true });
  }
});
