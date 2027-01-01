import assert from "node:assert/strict";
import test from "node:test";
import { learningCases } from "../../support/research-evaluation/learning-cases.ts";
import { validateRubric } from "../../support/research-evaluation/learning.validators.ts";

test("rubrics preserve conjunction, alternatives and deliberate omissions without entering case inputs", () => {
  for (const { input, rubric } of learningCases) {
    assert.equal("outcomes" in input, false);
    assert.deepEqual(validateRubric(input, rubric), rubric);
    const mutation = structuredClone(rubric);
    const span = mutation.outcomes[0]?.alternatives[0]?.[0];
    assert.ok(span);
    span.end += 1;
    assert.throws(() => validateRubric(input, mutation), /Invalid source span/);
    assert.throws(
      () =>
        validateRubric(input, {
          ...rubric,
          outcomes: [...rubric.outcomes, ...rubric.outcomes],
        }),
      /identity/,
    );
  }
  assert.ok(
    learningCases.some((c) =>
      c.rubric.outcomes.some((o) => o.alternatives.length === 0),
    ),
  );
  assert.ok(
    learningCases.some((c) =>
      c.rubric.outcomes.some((o) =>
        o.alternatives.some((group) => group.length > 1),
      ),
    ),
  );
});
