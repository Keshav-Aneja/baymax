import test from "node:test";
import assert from "node:assert/strict";
import { RuleInterpreter } from "@baymax/user-preference-engine/policies/preferences";
test("rule interpreter distinguishes ambiguity from explicit interests", async () => {
  const rule = new RuleInterpreter();
  assert.equal(
    (
      await rule.interpret(
        "I want fewer generic AI news roundups, not to block AI engineering.",
      )
    ).changes.length,
    0,
  );
  assert.equal(
    (
      await rule.interpret(
        "I want to learn more about AI agents, not generic AI news.",
      )
    ).changes.length,
    0,
  );
  assert.equal(
    (await rule.interpret("I'm interested in databases.")).changes.length,
    1,
  );
});
