import assert from "node:assert/strict";
import { Effect, Layer } from "effect";
import {
  PublicDocumentHttpClient,
  PublicHttpClient,
  HttpClientError,
} from "@baymax/clients/http";
import {
  AcquisitionResult,
  Document,
  Source,
  KnowledgeOpportunity,
} from "@baymax/contracts/knowledge-opportunities";
import { LearnerContext } from "@baymax/contracts/user-preference-engine";
import { ResearchCycle } from "@baymax/contracts/research-curation";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";
import { createTestDatabase } from "../persistence/database.lifecycle.ts";
import { request, readRun } from "./benchmark.runner.ts";
import {
  bodySentences,
  htmlDocument,
  pdfDocument,
} from "../acquisition/document.fixture.ts";
const token = "synthetic-benchmark-token-0000000000",
  userId = "benchmark-learner";
export const fulltextCases = [
  {
    id: "verification",
    topic: "AI verification loop",
    objective: "Explain how a failing test closes the AI verification loop",
    aliases: ["AI verification", "failing test", "verification loop"],
    format: "html",
    sentences: [
      "An AI verification loop runs a check after an agent makes a change.",
      "A failing test supplies evidence that the attempted change did not satisfy the required behavior.",
      "The agent uses that failure to revise its change and rerun the same check before accepting its work.",
    ],
  },
  {
    id: "inference",
    topic: "LLM inference engineering",
    objective:
      "Explain how the KV cache reduces repeated computation during LLM inference",
    aliases: ["LLM inference", "KV cache", "decode"],
    format: "pdf",
    sentences: [
      "KV cache stores reusable key and value projections for previous tokens during LLM inference.",
      "The decoding stage reuses those projections to avoid recalculating earlier tokens.",
      "The KV cache reduces repeated computation during inference while consuming memory proportional to the tokens it retains.",
    ],
  },
  {
    id: "quarks",
    topic: "Understanding quarks",
    objective: "Define quarks and explain how they form hadrons",
    aliases: ["quarks", "quark", "hadrons", "strong interaction"],
    format: "html",
    sentences: bodySentences,
  },
] as const;
export async function runFullTextComparison(c: (typeof fulltextCases)[number]) {
  const rows = [];
  const url =
    "https://fixture.invalid/" +
    c.id +
    (c.format === "pdf" ? ".pdf" : "/article");
  const expected = c.sentences[0];
  for (const arm of ["metadata", "full-text"] as const) {
    const database = await createTestDatabase();
    let calls = 0,
      unexpected = 0;
    const publicNetwork = Layer.succeed(PublicHttpClient, {
      get: () =>
        Effect.suspend(() => {
          unexpected++;
          return Effect.fail(new HttpClientError({ kind: "invalid-request" }));
        }),
    });
    const documentNetwork = Layer.succeed(PublicDocumentHttpClient, {
      get: (input) =>
        Effect.sync(() => {
          calls++;
          assert.equal(input.url.toString(), url);
          return {
            status: 200 as const,
            bytes:
              c.format === "html"
                ? htmlDocument(c.sentences)
                : pdfDocument([c.sentences]),
            mediaType: c.format === "html" ? "text/html" : "application/pdf",
          };
        }),
    });
    const runtime = createRuntime(
      database.url,
      undefined,
      undefined,
      publicNetwork,
      {
        acquisition: {
          authorized: arm === "full-text",
          dailyLimit: 1,
          monthlyLimit: 1,
        },
      },
      undefined,
      "phase06-shadow",
      undefined,
      undefined,
      documentNetwork,
    );
    const app = createServer(runtime, { userId, userToken: token });
    const call = (path: string, payload?: object) =>
      request(app, path, payload);
    try {
      await call("/topics", {
        id: c.id,
        label: c.topic,
        kind: "concept",
        aliases: [...c.aliases],
      });
      const context = LearnerContext.parse(await call("/context"));
      await call("/events", {
        id: "intent-only",
        occurredAt: new Date().toISOString(),
        type: "exploration.budget",
        percent: 0,
        editionSize: 10,
      });
      const current = LearnerContext.parse(await call("/context"));
      assert.ok(current.profile.version >= context.profile.version);
      await call("/events", {
        id: "goal",
        occurredAt: new Date().toISOString(),
        type: "preferences.reviewed",
        expectedVersion: current.profile.version,
        changes: [
          {
            kind: "interest",
            topic: c.id,
            value: "interested",
            priority: "high",
            mode: "mastery",
          },
          {
            kind: "goal",
            topic: c.id,
            mode: "mastery",
            objective: c.objective,
          },
        ],
      });
      const source = Source.parse(
        await call("/knowledge/sources", {
          kind: "manual",
          name: "Synthetic authorized source",
          access: "private",
        }),
      );
      await call("/knowledge/imports", {
        sourceId: source.id,
        document: {
          title: c.topic,
          canonicalUrl: url,
          type: "research_paper",
          access: "private",
          discoveryOnly: true,
        },
      });
      const doc = Document.array().parse(await call("/knowledge/documents"))[0];
      assert.ok(doc);
      if (arm === "full-text") {
        const result = AcquisitionResult.parse(
          await call("/knowledge/acquisition/execute", {
            documentId: doc.id,
            documentVersion: doc.version,
            url,
            format: c.format,
            consent: true,
            permission: {
              basis: "owner-authorized-private-use",
              attested: true,
            },
          }),
        );
        assert.equal(result.outcome, "acquired", JSON.stringify(result));
      }
      await call("/knowledge/orchestration/run", {
        mode: "personalized",
        maxMinutes: 60,
        maxQueries: 10,
        maxExternalQueries: 0,
        useModel: false,
      });
      const opportunities = KnowledgeOpportunity.array().parse(
        await call("/knowledge/opportunities/qualified"),
      );
      const cycle = ResearchCycle.parse(
        await call("/research/cycles", {
          id: "matched-text",
          mode: "personalized",
          ranking: {
            mode: "mastery",
            maxRuns: 1,
            budget: {
              maxDocuments: 25,
              maxIterations: 8,
              maxTokens: 0,
              maxCostMicros: 0,
            },
          },
          maxMinutes: 60,
          useModel: false,
        }),
      );
      const runs = await Promise.all(
        cycle.runIds.map((id) => readRun(app, id)),
      );
      const passages = runs.flatMap(
        (r) => r.handoff?.package?.sequence.flatMap((a) => a.passages) ?? [],
      );
      const supported = passages.some(
        (p) =>
          p.text === expected &&
          p.locator?.sourceUrl === url &&
          p.documentVersion === 2,
      );
      assert.ok(
        passages.every(
          (p) => p.locator?.sourceUrl === url && p.documentVersion === 2,
        ),
      );
      assert.equal(unexpected, 0);
      const claims = runs.flatMap(
        (r) =>
          r.handoff?.package?.sequence.flatMap((a) =>
            a.claims.map((claim) => ({
              statement: claim.statement,
              citations: a.evidence
                .filter((ref) => ref.claimId === claim.id)
                .flatMap((ref) =>
                  a.passages
                    .filter((p) => p.id === ref.passageId)
                    .map((p) => ({
                      text: p.text,
                      relationship: ref.relationship,
                      page: p.locator?.page,
                    })),
                ),
            })),
          ) ?? [],
      );
      const deliveredEssentials = c.sentences.filter((expected) =>
        passages.some(
          (p) =>
            p.text === expected &&
            p.locator?.sourceUrl === url &&
            p.documentVersion === 2,
        ),
      ).length;
      rows.push({
        arm,
        requiredEssentials: c.sentences.length,
        deliveredEssentials,
        opportunities: opportunities.length,
        exactEssential: supported ? 1 : 0,
        deliveredPassages: passages.length,
        documentCalls: calls,
        chargedVersions: cycle.metrics.used.maxDocuments,
        claims,
      });
    } finally {
      await app.close();
      await runtime.dispose();
      await database.close();
    }
  }
  return rows;
}
