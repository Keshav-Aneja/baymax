import test from "node:test";
import assert from "node:assert/strict";
import {
  Document,
  EmergingResponse,
  EmergingCluster,
} from "@baymax/contracts/knowledge-opportunities";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";
import { isolatedDatabase } from "../../support/persistence/database.fixture.ts";
const owner = "synthetic-emerging-benchmark-0000000";
const config = { authorized: true, dailyLimit: 5, monthlyLimit: 5 };
const cases = [
  { topic: "closing the AI verification loop", repo: "VerificationLab" },
  { topic: "inference engineering", repo: "InferenceLab" },
  { topic: "quarks", repo: "QuarkSimulationLab" },
] as const;
for (const scenario of cases)
  test(
    "matched three-call engineering discovery: " + scenario.topic,
    async (t) => {
      const results = [];
      const root = "https://github.com/example/" + scenario.repo.toLowerCase();
      for (const arm of ["keyword", "multi-source"] as const) {
        const db = await isolatedDatabase(t);
        let calls = 0;
        const transport: typeof fetch = async (input) => {
          calls++;
          const url = new URL(String(input));
          if (url.hostname === "api.github.com")
            return Response.json({
              items: [
                {
                  id: 1,
                  full_name: "example/" + scenario.repo,
                  html_url: "https://github.com/example/" + scenario.repo,
                  private: false,
                  owner: { login: "example" },
                },
              ],
            });
          if (url.hostname === "public.api.bsky.app")
            return Response.json({
              posts: [
                {
                  uri: "at://did:plc:abc/app.bsky.feed.post/xyz",
                  author: { did: "did:plc:abc", handle: "fixture.invalid" },
                  record: {
                    facets: [
                      {
                        features: [
                          {
                            $type: "app.bsky.richtext.facet#link",
                            uri: root + "?utm_source=post",
                          },
                        ],
                      },
                    ],
                  },
                },
              ],
            });
          if (url.hostname === "context7.com")
            return Response.json({
              codeSnippets: [
                {
                  sourceFile: root + "/blob/v1/docs/guide.md",
                  pageTitle: "Original technical guide",
                },
              ],
            });
          throw Error("Unexpected network call");
        };
        const runtime = createRuntime(db, undefined, transport, undefined, {
          github: config,
          bluesky: config,
          context7: { ...config, apiKey: "synthetic" },
        });
        const app = createServer(runtime, {
          userId: "fixture",
          userToken: owner,
        });
        async function request(path: string, payload?: object) {
          const r = await app.inject({
            url: "/api/v1/knowledge" + path,
            method: payload ? "POST" : "GET",
            headers: { authorization: "Bearer " + owner },
            ...(payload ? { payload } : {}),
          });
          assert.equal(r.statusCode, 200, r.body);
          return r.json() as unknown;
        }
        const execute = async (kind: string, query: string) => {
          const r = EmergingResponse.parse(
            await request("/emerging/execute", { kind, query, consent: true }),
          );
          assert.equal(r.status, "succeeded");
        };
        try {
          await execute("github", scenario.topic);
          if (arm === "keyword") {
            await new Promise((r) => setTimeout(r, 1050));
            await execute("github", scenario.topic + " implementation");
            await new Promise((r) => setTimeout(r, 1050));
            await execute("github", scenario.topic + " examples");
          } else {
            await execute("bluesky", scenario.topic);
            await execute("context7", scenario.topic);
          }
          const docs = Document.array().parse(await request("/documents"));
          const clusters = EmergingCluster.array().parse(
            await request("/emerging/clusters"),
          );
          results.push({
            arm,
            calls,
            resources: docs.length,
            projects: clusters.length,
            signals: clusters[0]?.signalCount,
            evidence: docs.filter(
              (d) => !d.content.discoveryOnly && d.content.description,
            ).length,
          });
        } finally {
          await app.close();
          await runtime.dispose();
        }
      }
      assert.deepEqual(results, [
        {
          arm: "keyword",
          calls: 3,
          resources: 1,
          projects: 1,
          signals: 1,
          evidence: 0,
        },
        {
          arm: "multi-source",
          calls: 3,
          resources: 2,
          projects: 1,
          signals: 3,
          evidence: 0,
        },
      ]);
      t.diagnostic(
        JSON.stringify({ topic: scenario.topic, synthetic: true, results }),
      );
    },
  );
