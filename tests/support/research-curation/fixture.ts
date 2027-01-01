import assert from "node:assert/strict";
import type { FastifyInstance } from "fastify";
import {
  LearningPlan,
  Source,
} from "@baymax/contracts/knowledge-opportunities";
import {
  RankingResult,
  type ResearchBudget,
} from "@baymax/contracts/research-curation";
export const researchToken = "synthetic-research-token-00000000000";
export const researchCall = (
  app: FastifyInstance,
  url: string,
  payload?: object,
  token = researchToken,
) =>
  app.inject({
    url: "/api/v1" + url,
    method: payload ? "POST" : "GET",
    headers: { authorization: "Bearer " + token },
    ...(payload ? { payload } : {}),
  });
export async function prepareResearch(
  app: FastifyInstance,
  budget: ResearchBudget,
  access: "private" | "public" = "private",
) {
  const call = (url: string, payload?: object) =>
    researchCall(app, url, payload);
  const at = "2027-01-01T00:00:00Z";
  assert.equal(
    (
      await call("/topics", {
        id: "consensus",
        label: "Consensus",
        kind: "concept",
      })
    ).statusCode,
    201,
  );
  assert.equal(
    (
      await call("/events", {
        id: "interest",
        type: "preference.declared",
        topicId: "consensus",
        value: "interested",
        occurredAt: at,
      })
    ).statusCode,
    201,
  );
  const source = Source.parse(
    (
      await call("/knowledge/sources", {
        kind: "manual",
        name: "Research fixture",
        access,
      })
    ).json(),
  );
  for (const [index, title] of [
    "Consensus protocol mechanism",
    "Consensus evaluation and limitations",
  ].entries()) {
    assert.equal(
      (
        await call("/knowledge/imports", {
          sourceId: source.id,
          document: {
            title,
            canonicalUrl: "https://example.org/consensus-" + index,
            type: "research_paper",
            access,
            description:
              "Source-provided abstract about consensus and replication.",
          },
        })
      ).statusCode,
      201,
    );
  }
  const plan = LearningPlan.parse(
    (await call("/knowledge/learning/plan", { maxMinutes: 30 })).json(),
  );
  assert.equal(
    (await call("/knowledge/opportunities/build", { planId: plan.id }))
      .statusCode,
    200,
  );
  const ranked = await call("/research/rank", {
    mode: "mastery",
    maxRuns: 1,
    budget,
  });
  assert.equal(ranked.statusCode, 200, ranked.body);
  const run = RankingResult.parse(ranked.json()).runs[0];
  assert.ok(run);
  return run;
}
