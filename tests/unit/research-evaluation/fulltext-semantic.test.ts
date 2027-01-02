import test from "node:test";
import assert from "node:assert/strict";
import { fulltextJudgeInput } from "../../support/research-evaluation/fulltext.semantic.ts";
import {
  fulltextCases,
  type runFullTextComparison,
} from "../../support/research-evaluation/fulltext.runner.ts";
import {
  createSemanticJudge,
  semanticModel,
} from "../../support/research-evaluation/semantic.service.ts";
import {
  mockDecisionResponse,
  mockGoUsage,
} from "../../support/research-evaluation/semantic.fixture.ts";
test("paired semantic evaluation is blinded, source grounded, separately guarded and never invents a score from missing answers", async () => {
  const scenario = fulltextCases[0];
  assert.ok(scenario);
  const rows: Awaited<ReturnType<typeof runFullTextComparison>> = [
    {
      arm: "metadata",
      opportunities: 0,
      exactEssential: 0,
      requiredEssentials: 3,
      deliveredEssentials: 0,
      deliveredPassages: 0,
      documentCalls: 0,
      chargedVersions: 0,
      claims: [],
    },
    {
      arm: "full-text",
      opportunities: 1,
      exactEssential: 1,
      requiredEssentials: 3,
      deliveredEssentials: 1,
      deliveredPassages: 1,
      documentCalls: 1,
      chargedVersions: 1,
      claims: [
        {
          statement: scenario.sentences[0],
          citations: [
            {
              text: scenario.sentences[0],
              relationship: "supports",
              page: undefined,
            },
          ],
        },
      ],
    },
  ];
  const input = fulltextJudgeInput(scenario, rows, true);
  assert.equal(input.mapping[0]?.arm, "full-text");
  assert.ok(
    !input.state.includes('"arm"') &&
      !input.state.includes("full-text") &&
      !input.state.includes("metadata"),
  );
  assert.equal(Object.keys(input.questions).length, 8);
  let calls = 0;
  const judge = createSemanticJudge("synthetic-key", async (url, init) => {
    calls++;
    if (String(url) === semanticModel.usageUrl) return mockGoUsage();
    assert.equal(String(url), semanticModel.baseUrl + "/systemone");
    return Response.json(mockDecisionResponse(JSON.parse(String(init?.body))));
  });
  const evaluated = await judge.judgeDecision(input);
  assert.equal(calls, 2);
  assert.equal(Object.keys(evaluated.answers).length, 8);
  assert.equal(judge.usage().chargedMicros, 0);
  const rejected = createSemanticJudge("synthetic-key", async (url, init) => {
    if (String(url) === semanticModel.usageUrl) return mockGoUsage();
    const response = mockDecisionResponse(JSON.parse(String(init?.body)));
    delete response.answers["candidate-1-coverage"];
    return Response.json(response);
  });
  await assert.rejects(rejected.judgeDecision(input), /missing or invented/);
});
