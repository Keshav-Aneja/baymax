import test from "node:test";
import assert from "node:assert/strict";
import {
  Document,
  ScholarlyResponse,
  DiscoveryMatch,
} from "@baymax/contracts/knowledge-opportunities";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";
import { isolatedDatabase } from "../../support/persistence/database.fixture.ts";

const token = "synthetic-scholarly-benchmark-0000";
const quota = { authorized: true, dailyLimit: 10, monthlyLimit: 10 };
const cases = [
  {
    topic: "closing the AI verification loop",
    seed: "AI verification loop",
    neighbor: "Counterexample-guided feedback",
    id: "1",
  },
  {
    topic: "inference engineering",
    seed: "Inference engineering",
    neighbor: "Paged key-value cache allocation",
    id: "2",
  },
  {
    topic: "quarks",
    seed: "Quarks",
    neighbor: "Color confinement and hadron spectra",
    id: "3",
  },
] as const;

for (const scenario of cases)
  test(
    "matched three-call scholarly acquisition: " + scenario.topic,
    async (t) => {
      const reports: {
        arm: string;
        requests: number;
        relevantLeads: number;
        evidenceText: number;
      }[] = [];
      for (const arm of ["keyword", "citation"] as const) {
        const db = await isolatedDatabase(t);
        let requests = 0;
        const root = "10.1234/root-" + scenario.id,
          neighbor = "10.1234/neighbor-" + scenario.id;
        const transport: typeof fetch = async (input) => {
          requests++;
          const url = new URL(String(input));
          if (url.hostname === "api.openalex.org" && url.pathname === "/works")
            return Response.json({
              results: [
                {
                  id: "https://openalex.org/W" + scenario.id,
                  doi: "https://doi.org/" + root,
                  title: scenario.seed,
                  related_works: [],
                },
              ],
            });
          if (url.hostname === "api.opencitations.net")
            return Response.json([
              { citing: "doi:" + root, cited: "doi:" + neighbor },
            ]);
          if (url.hostname === "api.crossref.org")
            return Response.json({
              message: { DOI: neighbor, title: [scenario.neighbor] },
            });
          throw Error("Unexpected provider");
        };
        const runtime = createRuntime(db, undefined, transport, undefined, {
          openalex: quota,
          opencitations: quota,
          scholarlyCrossref: quota,
        });
        const app = createServer(runtime, {
          userId: "fixture",
          userToken: token,
        });
        const call = async (path: string, payload?: object) => {
          const response = await app.inject({
            url: "/api/v1/knowledge" + path,
            method: payload ? "POST" : "GET",
            headers: { authorization: "Bearer " + token },
            ...(payload ? { payload } : {}),
          });
          assert.equal(response.statusCode, 200, response.body);
          return response.json() as unknown;
        };
        const run = async (payload: object) => {
          const r = ScholarlyResponse.parse(
            await call("/scholarly/execute", { ...payload, consent: true }),
          );
          assert.equal(r.status, "succeeded");
          return r;
        };
        try {
          await run({ kind: "discover", query: scenario.topic });
          if (arm === "keyword") {
            await new Promise((r) => setTimeout(r, 1050));
            await run({ kind: "discover", query: scenario.topic + " method" });
            await new Promise((r) => setTimeout(r, 1050));
            await run({
              kind: "discover",
              query: scenario.topic + " foundations",
            });
          } else {
            const graph = await run({
              kind: "citations",
              doi: root,
              maxDepth: 1,
              maxNodes: 2,
              maxCalls: 1,
            });
            assert.deepEqual(graph.discoveredNodes, [root, neighbor]);
            await run({
              kind: "resolve",
              provider: "crossref",
              identity: { doi: neighbor },
            });
          }
          const docs = Document.array().parse(await call("/documents"));
          const relevantLeads = docs.filter(
            (d) => d.content.doi === root || d.content.doi === neighbor,
          ).length;
          const evidenceText = docs.filter(
            (d) => d.content.description && !d.content.discoveryOnly,
          ).length;
          if (arm === "citation") {
            const matches = DiscoveryMatch.array().parse(
              await call("/discovery/search", { query: scenario.seed }),
            );
            const rootMatch = matches.find(
              (m) => m.document.content.doi === root,
            );
            const related = docs.find((d) => d.content.doi === neighbor);
            assert.ok(
              related && rootMatch?.relatedDocumentIds.includes(related.id),
            );
          }
          reports.push({ arm, requests, relevantLeads, evidenceText });
        } finally {
          await app.close();
          await runtime.dispose();
        }
      }
      assert.deepEqual(reports, [
        { arm: "keyword", requests: 3, relevantLeads: 1, evidenceText: 0 },
        { arm: "citation", requests: 3, relevantLeads: 2, evidenceText: 0 },
      ]);
      t.diagnostic(
        JSON.stringify({ topic: scenario.topic, synthetic: true, reports }),
      );
    },
  );
