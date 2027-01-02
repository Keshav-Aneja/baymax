import assert from "node:assert/strict";
import test from "node:test";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";
import { createTestDatabase } from "../../support/persistence/database.lifecycle.ts";
import {
  Document,
  GatewayCapability,
  GatewaySearchResult,
} from "@baymax/contracts/knowledge-opportunities";

void test(
  "opt-in personal web research uses real Purili discovery as leads, never evidence",
  { skip: process.env.BAYMAX_LIVE_PURILI !== "1", timeout: 120000 },
  async () => {
    const db = await createTestDatabase();
    const runtime = createRuntime(db.url, undefined, undefined, undefined, {
      purili: { authorized: true, dailyLimit: 4, monthlyLimit: 12 },
    });
    const userToken = "live-web-evaluation-owner-0001";
    const app = createServer(runtime, {
      userId: "live-web-evaluation",
      userToken,
    });
    const headers = { authorization: "Bearer " + userToken };
    try {
      const capabilities = await app.inject({
        method: "GET",
        url: "/api/v1/knowledge/research-gateway/capabilities",
        headers,
      });
      assert.equal(capabilities.statusCode, 200);
      assert.equal(
        GatewayCapability.array()
          .parse(capabilities.json())
          .find((c) => c.provider === "purili")?.enabled,
        true,
      );
      for (const query of [
        "LLM inference tokenization prefill decode benchmark",
        "site:x.com vLLM inference continuous batching",
      ]) {
        const result = await app.inject({
          method: "POST",
          url: "/api/v1/knowledge/research-gateway/search",
          headers,
          payload: { query, providers: ["purili"], limit: 5, consent: true },
        });
        assert.equal(result.statusCode, 200, "real provider route failed");
        const parsed = GatewaySearchResult.parse(result.json());
        console.log(
          JSON.stringify({
            query,
            status: parsed.status,
            executions: parsed.executions.map((e) => ({
              status: e.status,
              resultCount: e.resultCount,
              reason: e.reason,
            })),
          }),
        );
        if (query.startsWith("LLM")) {
          assert.equal(parsed.status, "succeeded");
          assert.ok(parsed.executions[0]?.resultCount);
        }
      }
      const docs = await app.inject({
        method: "GET",
        url: "/api/v1/knowledge/documents?limit=20",
        headers,
      });
      assert.equal(docs.statusCode, 200);
      const parsed = Document.array().parse(docs.json());
      assert.ok(parsed.length > 0);
      assert.ok(
        parsed.every(
          (d) =>
            d.content.discoveryOnly === true &&
            d.content.description === undefined,
        ),
      );
      console.log(
        JSON.stringify({
          documents: parsed.map((d) => ({
            title: d.content.title,
            url: d.content.canonicalUrl,
          })),
          xResults: parsed.filter((d) =>
            new URL(d.content.canonicalUrl).hostname.endsWith("x.com"),
          ).length,
        }),
      );
    } finally {
      await app.close();
      await runtime.dispose();
      await db.close();
    }
  },
);
