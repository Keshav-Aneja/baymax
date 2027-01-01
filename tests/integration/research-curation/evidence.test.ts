import test from "node:test";
import assert from "node:assert/strict";
import {
  EvidenceBundle,
  Investigation,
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
import { PostgresDatabase } from "@baymax/persistence/postgres";
test("research extracts passage-backed claim assessments and reusable atoms, persisted and scoped", async (t) => {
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
      (await researchCall(app, "/research/runs/" + run.id + "/investigate", {}))
        .statusCode,
      200,
    );
    const response = await researchCall(
      app,
      "/research/runs/" + run.id + "/evidence",
      {},
    );
    assert.equal(response.statusCode, 200, response.body);
    const bundle = EvidenceBundle.parse(response.json());
    assert.equal(bundle.extraction, "deterministic");
    assert.ok(bundle.passages.length > 0);
    assert.ok(bundle.claims.length > 0);
    assert.ok(bundle.atoms.length > 0);
    assert.ok(
      bundle.atoms.every(
        (atom) =>
          atom.epistemicStatus === "source-reported" &&
          atom.limitations.length > 0,
      ),
    );
    assert.ok(
      bundle.references.every((ref) =>
        bundle.passages.some(
          (p) =>
            p.id === ref.passageId &&
            p.documentId === ref.documentId &&
            p.documentVersion === ref.documentVersion,
        ),
      ),
    );
    assert.equal(
      (await researchCall(other, "/research/runs/" + run.id + "/evidence"))
        .statusCode,
      404,
    );
    const db = new PostgresDatabase(url);
    try {
      assert.ok(
        (
          await db.session.rows(
            "SELECT claim_id FROM research_atom_claims WHERE run_id=$1",
            [run.id],
          )
        ).length > 0,
      );
      assert.ok(
        (
          await db.session.rows(
            "SELECT reference_id FROM research_atom_evidence WHERE run_id=$1",
            [run.id],
          )
        ).length > 0,
      );
    } finally {
      await db.close();
    }
    await app.close();
    await runtime.dispose();
    runtime = createRuntime(url);
    app = createServer(runtime, { userId: "u", userToken: researchToken });
    assert.deepEqual(
      EvidenceBundle.parse(
        (
          await researchCall(app, "/research/runs/" + run.id + "/evidence", {})
        ).json(),
      ),
      bundle,
    );
  } finally {
    await app.close();
    await other.close();
    await runtime.dispose();
    await otherRuntime.dispose();
  }
});
test("a fabricated model citation falls back to valid source-attributed extraction", async (t) => {
  const url = await isolatedDatabase(t);
  let calls = 0;
  const transport: typeof fetch = async () => {
    calls++;
    return new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify({
                claims: [
                  {
                    statement: "Invented benchmark",
                    kind: "factual",
                    references: [
                      { passageId: "fake", relationship: "supports" },
                    ],
                  },
                ],
              }),
            },
          },
        ],
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };
  const runtime = createRuntime(
    url,
    {
      baseUrl: "http://127.0.0.1:9999/v1",
      model: "fixture",
      researchPricing: { inputMicrosPerMillion: 1, outputMicrosPerMillion: 1 },
    },
    transport,
  );
  const app = createServer(runtime, { userId: "u", userToken: researchToken });
  try {
    const run = await prepareResearch(app, {
      maxDocuments: 6,
      maxIterations: 3,
      maxTokens: 10000,
      maxCostMicros: 10000,
    });
    await researchCall(app, "/research/runs/" + run.id + "/investigate", {});
    const response = await researchCall(
      app,
      "/research/runs/" + run.id + "/evidence",
      { useModel: true },
    );
    assert.equal(response.statusCode, 200, response.body);
    const result = EvidenceBundle.parse(response.json());
    assert.equal(calls, 1);
    assert.equal(result.extraction, "fallback");
    assert.ok(
      result.claims.every((claim) => claim.statement !== "Invented benchmark"),
    );
  } finally {
    await app.close();
    await runtime.dispose();
  }
});

test("revised source versions block claim promotion instead of silently accepting stale passages", async (t) => {
  const url = await isolatedDatabase(t);
  const runtime = createRuntime(url),
    app = createServer(runtime, { userId: "u", userToken: researchToken });
  try {
    const run = await prepareResearch(app, {
      maxDocuments: 6,
      maxIterations: 3,
      maxTokens: 0,
      maxCostMicros: 0,
    });
    const investigation = Investigation.parse(
      (
        await researchCall(app, "/research/runs/" + run.id + "/investigate", {})
      ).json(),
    );
    const retrieved = investigation.results.flatMap(
      (item) => item.documents,
    )[0];
    assert.ok(retrieved);
    const sourceId = retrieved.sourceIds[0];
    assert.ok(sourceId);
    assert.equal(
      (
        await researchCall(app, "/knowledge/imports", {
          sourceId,
          document: {
            ...retrieved.document.content,
            description: "Revised source-provided abstract.",
          },
        })
      ).statusCode,
      201,
    );
    const response = await researchCall(
      app,
      "/research/runs/" + run.id + "/evidence",
      {},
    );
    assert.equal(response.statusCode, 409);
    assert.equal(
      (
        await researchCall(app, "/research/runs/" + run.id + "/evidence")
      ).json(),
      null,
    );
    assert.equal(
      ResearchRun.array()
        .parse((await researchCall(app, "/research/runs")).json())
        .find((item) => item.id === run.id)?.status,
      "blocked",
    );
  } finally {
    await app.close();
    await runtime.dispose();
  }
});
