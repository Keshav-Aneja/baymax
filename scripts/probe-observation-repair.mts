/** Deterministic runtime ledger probe over actual previously acquired source
 * fragments and an actual independently reviewed model curriculum.
 * This is not a model quality or human-mastery evaluation. No network/model calls. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Effect } from "effect";
import { z } from "zod";
import { createTestDatabase } from "../tests/support/persistence/database.lifecycle.ts";
import { createRuntime } from "../apps/backend/src/bootstrap/runtime.ts";
import { createServer } from "../apps/backend/src/server.ts";
import { CurriculumRevision } from "@baymax/contracts/knowledge-opportunities/curriculum";
import {
  Source,
  LearningPlan,
  OpportunityBuildResult,
} from "@baymax/contracts/knowledge-opportunities";
import {
  RankingResult,
  ResearchRun,
  Investigation,
  GapReport,
} from "@baymax/contracts/research-curation";
import { ObservationRepairPreview } from "@baymax/contracts/research-curation/observation-repair";
import { KnowledgeStore } from "@baymax/knowledge-opportunity-engine/ports";
import { ResearchStore } from "@baymax/research-curation-engine/ports";
import { postgresRepositories } from "@baymax/persistence/postgres";

const path = process.env.BAYMAX_REAL_CURRICULUM_PATH;
const corpusPath = process.env.BAYMAX_REAL_SOURCE_FRAGMENTS_PATH;
assert.ok(
  path && corpusPath,
  "Provide actual saved model curriculum and previously acquired licensed fragments",
);
const actual = z
  .object({ revision: CurriculumRevision })
  .parse(JSON.parse(await readFile(path, "utf8"))).revision;
const Fragment = z.object({
  title: z.string(),
  url: z.string().url(),
  text: z.string().min(50).max(8000),
  licenseUrl: z.string().url(),
  sourceSha: z.string(),
  firstLine: z.number(),
  lastLine: z.number(),
});
const fragments = Fragment.array()
  .min(1)
  .parse(JSON.parse(await readFile(corpusPath, "utf8")));
assert.ok(
  actual.draft.studyDays.some((day) =>
    day.concepts.some((concept) => concept.toLowerCase().includes("tokenizer")),
  ),
  "The actual plan must include tokenizer study",
);

for (const goal of [
  undefined,
  "interest",
  "Define Tokenizer; Explain how Tokenizer uses normalization to encode text",
  "Define Tokenizer",
]) {
  const db = await createTestDatabase();
  const userId = "evaluation-learner",
    userToken = "actual-research-ledger-probe-0000000000";
  const runtime = createRuntime(
    db.url,
    undefined,
    undefined,
    undefined,
    {},
    undefined,
    "phase04",
  );
  const app = createServer(runtime, { userId, userToken });
  const repositories = postgresRepositories(db.url);
  const op = async (path: string, payload?: object): Promise<unknown> => {
    const response = await app.inject({
      method: payload === undefined ? "GET" : "POST",
      url: "/api/v1" + path,
      headers: { authorization: "Bearer " + userToken },
      ...(payload === undefined ? {} : { payload }),
    });
    assert.ok(
      [200, 201].includes(response.statusCode),
      path + ": " + response.statusCode,
    );
    return response.json();
  };
  try {
    await op("/context");
    // Identical actual reviewed draft; confirmation regenerates only the server binding.
    await Effect.runPromise(
      Effect.gen(function* () {
        const st = yield* KnowledgeStore;
        yield* Effect.promise(() =>
          st.transaction(async (tx) => {
            await tx.assertCurriculumProfile(
              userId,
              actual.draft.profileVersion,
            );
            await tx.saveCurriculumDraft(userId, actual.draft);
          }),
        );
      }).pipe(Effect.provide(repositories)),
    );
    const revision = CurriculumRevision.parse(
      await op("/knowledge/curricula/confirm", {
        draftId: actual.draft.id,
        expectedRevision: 0,
        idempotencyKey: "observed-ledger-replay-v3",
      }),
    );
    const source = Source.parse(
      await op("/knowledge/sources", {
        kind: "manual",
        name: "Actual previously acquired licensed public documentation fragments",
        access: "private",
      }),
    );
    for (const f of fragments)
      await op("/knowledge/imports", {
        sourceId: source.id,
        document: {
          canonicalUrl: f.url,
          title: f.title,
          description: f.text,
          type: "documentation",
          access: "private",
          references: [f.licenseUrl, f.url],
          externalId:
            "raw-sha256-" + f.sourceSha + "-L" + f.firstLine + "-" + f.lastLine,
        },
      });
    let planId = revision.binding.learningPlanId;
    if (goal !== undefined) {
      // Independent ordinary topic workflow on disposable evaluation learner. No
      // assessment/mastery/fabricated observations; don't mutate the confirmed draft.
      await op("/topics", {
        id: "tokenizer",
        label: "Tokenizer",
        kind: "concept",
      });
      await op("/events", {
        id: "inference-topic-tokenizer",
        type: "preference.declared",
        topicId: "tokenizer",
        value: "interested",
        occurredAt: new Date().toISOString(),
      });
      if (goal !== "interest")
        await op("/events", {
          id: "inference-tokenizer-goal",
          type: "preferences.reviewed",
          expectedVersion: 1,
          occurredAt: new Date().toISOString(),
          changes: [
            {
              kind: "goal",
              topic: "Tokenizer",
              mode: "practical",
              objective: goal,
            },
          ],
        });
      planId = LearningPlan.parse(
        await op("/knowledge/learning/plan", { maxMinutes: 60, maxIntents: 1 }),
      ).id;
    }
    const built = OpportunityBuildResult.parse(
      await op("/knowledge/opportunities/build", { planId }),
    );
    const ranking = RankingResult.parse(
      await op("/research/rank", {
        mode: goal === "interest" ? "mastery" : "practical",
        maxRuns: 1,
        budget: {
          maxDocuments: 12,
          maxIterations: 10,
          maxTokens: 0,
          maxCostMicros: 0,
        },
      }),
    );
    const run = ranking.runs[0];
    const metadata = {
      case: goal ?? "confirmed-curriculum-empty-topic",
      fragments: fragments.length,
      buildQueries: built.queries,
      opportunities: built.opportunities.length,
      rankedRuns: ranking.runs.length,
    };
    if (!run) {
      console.log(JSON.stringify(metadata));
      continue;
    }
    const prefix = "/research/runs/" + run.id;
    const investigation = Investigation.parse(
      await op(prefix + "/investigate", {}),
    );
    await op(prefix + "/evidence", {});
    await op(prefix + "/synthesis", {});
    const preview = ObservationRepairPreview.parse(
      await op(prefix + "/gaps/observation-preview", { maxFollowups: 4 }),
    );
    const gaps = GapReport.parse(
      await op(prefix + "/gaps", { maxFollowups: 4 }),
    );
    const actualLedger = await Effect.runPromise(
      Effect.gen(function* () {
        const st = yield* ResearchStore;
        return yield* Effect.promise(async () => ({
          actions: await st.criterionActions(userId, run.id),
          objective: await st.runObjective(userId, run.id),
        }));
      }).pipe(Effect.provide(repositories)),
    );
    const final = ResearchRun.array()
      .parse(await op("/research/runs"))
      .find((item) => item.id === run.id);
    assert.ok(final);
    console.log(
      JSON.stringify({
        ...metadata,
        runId: run.id,
        planningState: actualLedger.objective?.planningState,
        budget: run.budget,
        initialUsage: investigation.run.usage,
        finalUsage: final.usage,
        previewEligible: preview.eligible,
        stopReason: gaps.stopReason,
        actions: actualLedger.actions.map((action) => ({
          criterion: action.criterionId,
          strategy: action.strategy,
          before: action.before,
          after: action.after,
          gain: action.gain,
          stopDetail: action.stopDetail,
          passages:
            gaps.gaps.find((gap) => gap.id === action.gapId)?.followup?.passages
              .length ?? 0,
        })),
      }),
    );
  } finally {
    await app.close();
    await runtime.dispose();
    await db.close();
  }
}
