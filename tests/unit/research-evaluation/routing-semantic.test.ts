import test from "node:test";
import assert from "node:assert/strict";
import { DecisionInput } from "../../../packages/clients/src/agent/agent.validators.ts";
import { routingCases } from "../../support/research-evaluation/routing-cases.ts";
import { routingJudgeInput } from "../../support/research-evaluation/routing.semantic.ts";
test("independent routing judge receives blinded candidates but no expected labels or private objectives", () => {
  const tasks = routingCases.filter((t) => t.split === "holdout").slice(0, 3);
  const input = routingJudgeInput(tasks, 0),
    swapped = routingJudgeInput(tasks, 1);
  assert.equal(Object.keys(input.questions).length, 3);
  assert.ok(input.mapping.every((x, i) => x.A === swapped.mapping[i]?.B));
  assert.ok(
    !input.state.includes("expected") &&
      !input.state.includes("CONFIDENTIAL_OWNER_CONTEXT"),
  );
  assert.ok(!input.state.includes('"arm"'));
  assert.ok(
    DecisionInput.safeParse({ state: input.state, questions: input.questions })
      .success,
  );
});
