import test from "node:test";
import assert from "node:assert/strict";
import {
  EvidenceBundle,
  KnowledgePackage,
  MemoryReport,
  VerificationReport,
  PackageFreshness,
} from "@baymax/contracts/research-curation";
import {
  PostgresDatabase,
  DocumentEmbeddings,
} from "@baymax/persistence/postgres";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";
import { isolatedDatabase } from "../../support/persistence/database.fixture.ts";
import {
  prepareResearch,
  researchCall,
  researchToken,
} from "../../support/research-curation/fixture.ts";
const budget = {
  maxDocuments: 6,
  maxIterations: 3,
  maxTokens: 0,
  maxCostMicros: 0,
};
test("verification caches only validated source versions, semantic memory respects ownership and invalidates stale text", async (t) => {
  const url = await isolatedDatabase(t),
    runtime = createRuntime(url),
    app = createServer(runtime, { userId: "u", userToken: researchToken }),
    other = createServer(runtime, {
      userId: "other",
      userToken: researchToken,
    });
  const db = new PostgresDatabase(url);
  try {
    const run = await prepareResearch(app, budget),
      prefix = "/research/runs/" + run.id;
    const call = async (path: string, payload?: object) => {
      const r = await researchCall(app, path, payload);
      assert.equal(r.statusCode, 200, r.body);
      return r.json() as unknown;
    };
    for (const step of ["investigate", "evidence", "synthesis", "gaps"])
      await call(prefix + "/" + step, {});
    const value = KnowledgePackage.parse(
      await call("/research/curate", { runIds: [run.id], maxMinutes: 30 }),
    );
    assert.equal(value.quality, "qualified");
    const first = VerificationReport.parse(
      await call(prefix + "/verification", {}),
    );
    assert.ok(first.metrics.assessed > 0);
    assert.equal(first.metrics.cached, 0);
    assert.equal(first.metrics.modelCalls, 0);
    assert.ok(first.pairs.every((p) => p.status === "current"));
    const again = VerificationReport.parse(
      await call(prefix + "/verification", {}),
    );
    assert.equal(again.metrics.cached, first.metrics.assessed);
    assert.equal(again.metrics.assessed, first.metrics.assessed);
    console.log(
      "VERIFICATION_CACHE " +
        JSON.stringify({
          coldComparisons: first.metrics.assessed,
          warmComparisons: again.metrics.assessed - again.metrics.cached,
          rightsRevalidated: true,
        }),
    );
    assert.equal(
      (await researchCall(other, prefix + "/verification", {})).statusCode,
      404,
    );
    assert.equal(
      (
        await researchCall(app, prefix + "/verification", {
          mode: "semantic",
          consent: false,
        })
      ).statusCode,
      400,
    );
    const memory = MemoryReport.parse(
      await call("/research/memory/search", { query: "consensus" }),
    );
    assert.ok(memory.entries.length);
    const remembered = memory.entries[0]!.passage;
    assert.equal(
      await new DocumentEmbeddings(db.session).save(
        "u",
        remembered.documentId,
        remembered.documentVersion,
        "fixture-v1",
        [1, 0, 0],
      ),
      true,
    );
    const query = {
      query: "totally different words",
      embedding: { model: "fixture-v1", values: [1, 0.01, 0] },
    };
    assert.ok(
      MemoryReport.parse(await call("/research/memory/search", query)).entries
        .length > 0,
    );
    assert.equal(
      MemoryReport.parse(
        (await researchCall(other, "/research/memory/search", query)).json(),
      ).entries.length,
      0,
    );
    const passage = value.sequence
      .flatMap((s) => s.passages)
      .find((p) => p.documentId === remembered.documentId)!;
    assert.ok(passage);
    const revision = await researchCall(app, "/knowledge/imports", {
      sourceId: passage.sourceIds[0],
      document: {
        canonicalUrl: passage.canonicalUrl,
        title: "Consensus revised",
        description: "Revised consensus text with different conclusions.",
        type: "research_paper",
        access: "private",
      },
    });
    assert.equal(revision.statusCode, 201, revision.body);
    const stale = VerificationReport.parse(
      await call(prefix + "/verification", {}),
    );
    assert.equal(stale.status, "needs-review");
    assert.ok(stale.metrics.stale > 0);
    assert.ok(
      stale.pairs
        .filter((p) => p.documentId === remembered.documentId)
        .every(
          (p) => p.status === "needs-review" && p.relation === "uncertain",
        ),
    );
    assert.equal(
      MemoryReport.parse(await call("/research/memory/search", query)).entries
        .length,
      0,
    );
    assert.equal(
      PackageFreshness.parse(await call(prefix + "/freshness", {})).status,
      "needs_review",
    );
  } finally {
    await db.close();
    await app.close();
    await other.close();
    await runtime.dispose();
  }
});
test("semantic assessment actual shared client accepts grounded paraphrase but never automatically replays or leaks private sources", async (t) => {
  const url = await isolatedDatabase(t);
  let semanticCalls = 0;
  const transport: typeof fetch = async (_input, init) => {
    const raw = JSON.parse(String(init?.body)) as {
      messages: { role: string; content: string }[];
    };
    const system = raw.messages[0]?.content ?? "",
      data = JSON.parse(raw.messages[1]?.content ?? "[]") as {
        pairId?: string;
        passageId?: string;
        text: string;
        statement?: string;
      }[];
    let output: unknown;
    if (system.includes("Judge only whether")) {
      semanticCalls++;
      await new Promise((resolve) => setTimeout(resolve, 30));
      output = {
        decisions: data.map((p) => ({
          pairId: p.pairId,
          relation: "supports",
          excerpt: p.text,
        })),
      };
    } else if (data.length && data[0]?.passageId) {
      output = {
        claims: [
          {
            statement: "The source describes replication and consensus.",
            kind: "factual",
            references: [
              { passageId: data[0].passageId, relationship: "supports" },
            ],
          },
        ],
      };
    } else throw Error("Unexpected model call");
    return Response.json({
      choices: [{ message: { content: JSON.stringify(output) } }],
    });
  };
  const runtime = createRuntime(
    url,
    {
      baseUrl: "https://model.invalid/v1",
      model: "fixture-semantic",
      apiKey: "fixture",
      researchPricing: { inputMicrosPerMillion: 0, outputMicrosPerMillion: 0 },
    },
    transport,
  );
  const app = createServer(runtime, {
    userId: "public-fixture",
    userToken: researchToken,
  });
  try {
    const run = await prepareResearch(
        app,
        { ...budget, maxTokens: 16000 },
        "public",
      ),
      prefix = "/research/runs/" + run.id;
    const call = async (path: string, payload?: object) => {
      const r = await researchCall(app, path, payload);
      assert.equal(r.statusCode, 200, r.body);
      return r.json() as unknown;
    };
    await call(prefix + "/investigate", {});
    const bundle = EvidenceBundle.parse(
      await call(prefix + "/evidence", { useModel: true }),
    );
    assert.ok(
      bundle.claims.some(
        (c) =>
          c.statement === "The source describes replication and consensus.",
      ),
      JSON.stringify(bundle.claims),
    );
    const literal = VerificationReport.parse(
      await call(prefix + "/verification", {}),
    );
    const requested = {
      mode: "semantic",
      consent: true,
      maxTokens: 16000,
      maxCostMicros: 0,
    };
    const noBudget = VerificationReport.parse(
      await call(prefix + "/verification", { ...requested, maxTokens: 0 }),
    );
    assert.equal(noBudget.metrics.modelCalls, 0);
    const concurrent = await Promise.all([
      researchCall(app, prefix + "/verification", requested),
      researchCall(app, prefix + "/verification", requested),
    ]);
    assert.ok(
      concurrent.every((r) => [200, 409].includes(r.statusCode)),
      concurrent.map((r) => r.body).join("\n"),
    );
    const successful = concurrent.find((r) => r.statusCode === 200);
    assert.ok(successful);
    const semantic = VerificationReport.parse(successful.json());
    assert.equal(semanticCalls, 1);
    assert.ok(semantic.metrics.supported > literal.metrics.supported);
    assert.ok(
      semantic.pairs.some(
        (p) => p.method === "semantic" && p.relation === "supports",
      ),
    );
    const reused = VerificationReport.parse(
      await call(prefix + "/verification", requested),
    );
    assert.equal(semanticCalls, 1);
    assert.equal(reused.metrics.cached, semantic.metrics.assessed);
    console.log(
      "VERIFICATION_SEMANTIC_PAIR " +
        JSON.stringify({
          literal: literal.metrics,
          semantic: semantic.metrics,
          reused: reused.metrics,
          actualFixtureModelCalls: semanticCalls,
        }),
    );
  } finally {
    await app.close();
    await runtime.dispose();
  }
});

test("configured semantic verifier never sends private or mixed-scope claims to the model", async (t) => {
  const url = await isolatedDatabase(t);
  let calls = 0;
  const runtime = createRuntime(
    url,
    {
      baseUrl: "https://model.invalid/v1",
      model: "fixture-private",
      apiKey: "fixture",
      researchPricing: { inputMicrosPerMillion: 0, outputMicrosPerMillion: 0 },
    },
    async () => {
      calls++;
      throw Error("Private data must not be dispatched");
    },
  );
  const app = createServer(runtime, {
    userId: "private-fixture",
    userToken: researchToken,
  });
  try {
    const run = await prepareResearch(app, budget, "private"),
      prefix = "/research/runs/" + run.id;
    for (const step of ["investigate", "evidence"]) {
      const r = await researchCall(app, prefix + "/" + step, {});
      assert.equal(r.statusCode, 200, r.body);
    }
    const db = new PostgresDatabase(url);
    try {
      const bundle = EvidenceBundle.parse(
        (await researchCall(app, prefix + "/evidence")).json(),
      );
      const claim = bundle.claims.find((c) => c.kind === "factual");
      assert.ok(claim);
      // A proposed private paraphrase is deliberately left unresolved, even with an authorized model budget.
      await db.session.execute(
        "UPDATE research_claims SET definition=$1 WHERE user_id=$2 AND run_id=$3 AND id=$4",
        [
          JSON.stringify({
            ...claim,
            statement: "The source discusses consensus and replication.",
            scope: "proposed",
          }),
          "private-fixture",
          run.id,
          claim.id,
        ],
      );
    } finally {
      await db.close();
    }
    const response = await researchCall(app, prefix + "/verification", {
      mode: "semantic",
      consent: true,
      maxTokens: 16000,
      maxCostMicros: 0,
    });
    assert.equal(response.statusCode, 200, response.body);
    const report = VerificationReport.parse(response.json());
    assert.ok(report.metrics.uncertain > 0);
    assert.equal(report.metrics.modelCalls, 0);
    assert.equal(calls, 0);
    assert.ok(
      report.limitations.some((s) => s.includes("Private or mixed-scope")),
    );
  } finally {
    await app.close();
    await runtime.dispose();
  }
});
