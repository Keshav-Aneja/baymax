import test from "node:test";
import assert from "node:assert/strict";
import { Effect, Layer } from "effect";
import { PublicHttpClient } from "@baymax/clients/http";
import {
  Document,
  RoutingPlan,
  RoutedRun,
} from "@baymax/contracts/knowledge-opportunities";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";
import { isolatedDatabase } from "../../support/persistence/database.fixture.ts";
const owner = "synthetic-routing-benchmark-000000";
const quota = { authorized: true, dailyLimit: 10, monthlyLimit: 10 };
const cases = [
  {
    topic: "closing the AI verification loop",
    repo: "VerificationLab",
    paper: "Verification feedback",
    expected: ["github", "openalex"],
  },
  {
    topic: "inference engineering",
    repo: "InferenceLab",
    paper: "Unrelated energy policy",
    expected: ["github", "context7"],
  },
  {
    topic: "quarks",
    repo: "UnrelatedToolkit",
    paper: "Color confinement",
    expected: ["openalex", "arxiv"],
  },
] as const;
for (const [index, scenario] of cases.entries())
  test("matched two-call routing benchmark: " + scenario.topic, async (t) => {
    const reports = [];
    for (const arm of ["fixed", "routed"] as const) {
      const db = await isolatedDatabase(t);
      const calls: string[] = [];
      const root = "https://github.com/example/" + scenario.repo.toLowerCase();
      const doc = root + "/blob/v1/docs/guide.md",
        doi = "10.1234/routing-" + index,
        preprint = "https://arxiv.org/abs/1234.5678";
      const transport: typeof fetch = async (input) => {
        const u = new URL(String(input));
        calls.push(u.hostname);
        if (u.hostname === "api.github.com")
          return Response.json({
            items: [
              {
                id: 1,
                full_name: "example/" + scenario.repo,
                html_url: root,
                private: false,
                owner: { login: "example" },
              },
            ],
          });
        if (u.hostname === "context7.com")
          return Response.json({
            codeSnippets: [
              {
                sourceFile: doc,
                pageTitle: "Original technical documentation",
              },
            ],
          });
        if (u.hostname === "api.openalex.org")
          return Response.json({
            results: [
              {
                id: "https://openalex.org/W" + (index + 1),
                doi: "https://doi.org/" + doi,
                title: scenario.paper,
                related_works: [],
              },
            ],
          });
        throw Error("Unexpected provider");
      };
      const network = Layer.succeed(PublicHttpClient, {
        get: (input) =>
          Effect.sync(() => {
            calls.push(input.url.hostname);
            return {
              status: 200 as const,
              body:
                '<feed xmlns="http://www.w3.org/2005/Atom"><entry><id>' +
                preprint +
                '</id><title>Quarks and confinement</title><link rel="alternate" href="' +
                preprint +
                '"/><summary>Quarks carry color charge and form hadrons. Confinement prevents isolated color-charged particles from being observed, while high-energy scattering provides evidence about their internal structure.</summary><published>2027-01-01T00:00:00Z</published><author><name>Fixture Author</name></author></entry></feed>',
            };
          }),
      });
      const runtime = createRuntime(db, undefined, transport, network, {
        github: quota,
        context7: { ...quota, apiKey: "synthetic" },
        openalex: quota,
      });
      const app = createServer(runtime, {
        userId: "fixture",
        userToken: owner,
      });
      const request = async (path: string, payload?: object) => {
        const r = await app.inject({
          url: "/api/v1/knowledge" + path,
          method: payload ? "POST" : "GET",
          headers: { authorization: "Bearer " + owner },
          ...(payload ? { payload } : {}),
        });
        assert.equal(r.statusCode, 200, r.body);
        return r.json() as unknown;
      };
      try {
        if (arm === "fixed") {
          await request("/emerging/execute", {
            kind: "github",
            query: scenario.topic,
            consent: true,
          });
          await request("/research-gateway/search", {
            query: scenario.topic,
            providers: ["openalex"],
            consent: true,
          });
        } else {
          const plan = RoutingPlan.parse(
            await request("/toolkit/plans", {
              objective: scenario.topic,
              publicQuery: scenario.topic,
              permittedProviders: ["github", "openalex", "context7", "arxiv"],
              maxCalls: 2,
            }),
          );
          assert.deepEqual(
            new Set(plan.steps.map((s) => s.provider)),
            new Set(scenario.expected),
          );
          const result = RoutedRun.parse(
            await request("/toolkit/plans/" + plan.id + "/execute", {
              consent: true,
              planVersion: 1,
            }),
          );
          assert.equal(result.actualCalls, 2);
        }
        const docs = Document.array().parse(await request("/documents"));
        const relevant = docs.filter((d) =>
          index === 0
            ? d.content.title.includes("Verification")
            : index === 1
              ? d.content.canonicalUrl === root ||
                d.content.canonicalUrl === doc
              : d.content.title.includes("Color confinement") ||
                d.content.title.includes("Quarks and confinement"),
        );
        reports.push({
          arm,
          calls: calls.length,
          relevant: relevant.length,
          eligibleText: relevant.filter(
            (d) => !d.content.discoveryOnly && Boolean(d.content.description),
          ).length,
        });
      } finally {
        await app.close();
        await runtime.dispose();
      }
    }
    console.log(
      "ROUTING_PAIR " + JSON.stringify({ topic: scenario.topic, reports }),
    );
    assert.equal(reports[0]?.calls, 2);
    assert.equal(reports[1]?.calls, 2);
    assert.equal(reports[0]?.relevant, index === 0 ? 2 : 1);
    assert.equal(reports[1]?.relevant, 2);
    assert.equal(reports[1]?.eligibleText, index === 2 ? 1 : 0);
  });
