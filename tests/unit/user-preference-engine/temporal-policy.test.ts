import test from "node:test";
import assert from "node:assert/strict";
import { inferenceFresh } from "@baymax/user-preference-engine/policies/temporal";
test("inferred evidence becomes stale after the freshness window", () => {
  const time = "2027-01-01T00:00:00Z";
  assert.equal(inferenceFresh([time], "2027-01-29T00:00:00Z"), true);
  assert.equal(inferenceFresh([time], "2027-02-01T00:00:00Z"), false);
});
