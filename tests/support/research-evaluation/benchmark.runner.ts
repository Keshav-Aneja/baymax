import assert from "node:assert/strict";
import type { LearningTreatment } from "@baymax/contracts/learning-engine/treatment";
import { performance } from "node:perf_hooks";
import type { FastifyInstance } from "fastify";
import { Effect, Layer } from "effect";
import { PublicHttpClient, HttpClientError } from "@baymax/clients/http";
import {
  Document,
  DiscoveryRun,
  KnowledgeOpportunity,
  Source,
} from "@baymax/contracts/knowledge-opportunities";
import {
  CanonicalSynthesis,
  EvidenceBundle,
  GapReport,
  Investigation,
  KnowledgePackage,
  ResearchCycle,
  ResearchHandoff,
} from "@baymax/contracts/research-curation";
import { LearnerContext } from "@baymax/contracts/user-preference-engine";
import { createRuntime } from "../../../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../../../apps/backend/src/server.ts";
import { createTestDatabase } from "../persistence/database.lifecycle.ts";
import { researchCall } from "../research-curation/fixture.ts";
import type { BenchmarkCase, SourceFixture } from "./benchmark.validators.ts";
import { fixtureUrl } from "./benchmark.validators.ts";
import { researchCutoff } from "./benchmark.dataset.ts";
import type {
  CaseObservation,
  RunObservation,
} from "./benchmark.observation.ts";

const userToken = "synthetic-benchmark-token-0000000000";
const learner = "benchmark-learner";
const other = "benchmark-other";

export async function request(
  app: FastifyInstance,
  path: string,
  input?: object,
) {
  const result = await researchCall(app, path, input, userToken);
  assert.ok(
    result.statusCode >= 200 && result.statusCode < 300,
    `${path}: HTTP ${result.statusCode} ${result.body}`,
  );
  return result.json() as unknown;
}

async function importSource(
  app: FastifyInstance,
  caseId: string,
  fixture: SourceFixture,
) {
  const source = Source.parse(
    await request(app, "/knowledge/sources", {
      kind: "manual",
      name: `Fixture ${fixture.id}`,
      access: "private",
    }),
  );
  await request(app, "/knowledge/imports", {
    sourceId: source.id,
    document: {
      canonicalUrl: fixtureUrl(caseId, fixture.id),
      title: fixture.title,
      description: fixture.text,
      type: fixture.type,
      access: "private",
    },
  });
}

async function initializeLearner(
  app: FastifyInstance,
  scenario: BenchmarkCase,
) {
  await request(app, "/topics", {
    id: scenario.id,
    label: scenario.topic,
    kind: "concept",
  });
  const context = LearnerContext.parse(await request(app, "/context"));
  // Only the topic and objective enter the planner. Gold answers, relevance and lineage labels never do.
  await request(app, "/events", {
    id: "benchmark-preferences",
    occurredAt: researchCutoff,
    type: "preferences.reviewed",
    expectedVersion: context.profile.version,
    changes: [
      {
        kind: "interest",
        topic: scenario.id,
        value: "interested",
        priority: "high",
        mode: "mastery",
      },
      {
        kind: "goal",
        topic: scenario.id,
        mode: "mastery",
        objective: scenario.objective,
      },
    ],
  });
}

export async function readRun(
  app: FastifyInstance,
  id: string,
): Promise<RunObservation> {
  const root = "/research/runs/" + id;
  const investigation = Investigation.parse(
    await request(app, root + "/investigation"),
  );
  const evidence = EvidenceBundle.nullable().parse(
    await request(app, root + "/evidence"),
  );
  const synthesis = CanonicalSynthesis.nullable().parse(
    await request(app, root + "/synthesis"),
  );
  const gaps = GapReport.nullable().parse(await request(app, root + "/gaps"));
  const value = KnowledgePackage.nullable().parse(
    await request(app, root + "/package"),
  );
  const handoff = value
    ? ResearchHandoff.parse(await request(app, root + "/handoff", {}))
    : null;
  return { investigation, evidence, synthesis, gaps, package: value, handoff };
}

/** Run the real HTTP/Effect pipeline in a disposable, isolated schema, not a mocked domain. */
export async function runBenchmarkCase(
  scenario: BenchmarkCase,
  treatment: LearningTreatment = "legacy",
): Promise<CaseObservation> {
  const fixture = await createTestDatabase();
  let outboundAttempts = 0;
  // The benchmark never installs a model client or a real network transport.
  const noNetwork = Layer.succeed(PublicHttpClient, {
    get: () =>
      Effect.suspend(() => {
        outboundAttempts++;
        return Effect.fail(new HttpClientError({ kind: "invalid-request" }));
      }),
  });
  const runtime = createRuntime(
    fixture.url,
    undefined,
    undefined,
    noNetwork,
    {},
    undefined,
    treatment,
  );
  const app = createServer(runtime, { userId: learner, userToken });
  const privateRuntime = createRuntime(
    fixture.url,
    undefined,
    undefined,
    noNetwork,
  );
  const privateApp = createServer(privateRuntime, { userId: other, userToken });
  try {
    await initializeLearner(app, scenario);
    for (const source of scenario.sources)
      await importSource(
        source.owner === "other" ? privateApp : app,
        scenario.id,
        source,
      );
    const documents = [
      ...Document.array().parse(await request(app, "/knowledge/documents")),
      ...Document.array().parse(
        await request(privateApp, "/knowledge/documents"),
      ),
    ];
    const start = performance.now();
    const discovery = DiscoveryRun.parse(
      await request(app, "/knowledge/orchestration/run", {
        mode: "personalized",
        maxMinutes: scenario.maxMinutes,
        maxQueries: 10,
        maxExternalQueries: 0,
        useModel: false,
      }),
    );
    const opportunities = KnowledgeOpportunity.array().parse(
      await request(app, "/knowledge/opportunities/qualified"),
    );
    const cycle = ResearchCycle.parse(
      await request(app, "/research/cycles", {
        id: "benchmark-cycle",
        mode: "personalized",
        ranking: { mode: "mastery", maxRuns: 1, budget: scenario.budget },
        maxMinutes: scenario.maxMinutes,
        useModel: false,
      }),
    );
    const runs = [];
    for (const id of cycle.runIds) runs.push(await readRun(app, id));
    return {
      documents,
      discovery,
      opportunities,
      cycle,
      runs,
      outboundAttempts,
      elapsedMs: Math.round(performance.now() - start),
    };
  } finally {
    try {
      await Promise.allSettled([app.close(), privateApp.close()]);
      await Promise.all([runtime.dispose(), privateRuntime.dispose()]);
    } finally {
      await fixture.close();
    }
  }
}
