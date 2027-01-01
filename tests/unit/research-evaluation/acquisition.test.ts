import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import { PublicHttpClient } from "@baymax/clients/http";
import {
  acquisitionReplay,
  canonicalRequest,
  syntheticCapture,
  validateCapture,
} from "../../support/research-evaluation/acquisition.replay.ts";
import { AttemptJournal } from "../../support/research-evaluation/acquisition.attempts.ts";
const at = "2027-01-02T00:00:00Z",
  fixture = syntheticCapture(
    "one",
    { id: "public", text: "coding agent execution feedback" },
    "arxiv",
    10,
    '<feed xmlns="http://www.w3.org/2005/Atom"></feed>',
  );
test("canonical URL normalizes only encoding, retaining repeated parameters and actual grammar", async () => {
  const a = new URL(
    "https://export.arxiv.org/api/query?search_query=all%3A%22coding+agent%22&start=0&start=1&max_results=20",
  );
  const b = new URL(
    "https://export.arxiv.org/api/query?max_results=20&start=1&search_query=all%3A%22coding%20agent%22&start=0",
  );
  assert.deepEqual(canonicalRequest(a), canonicalRequest(b));
  b.searchParams.delete("start", "1");
  assert.notDeepEqual(canonicalRequest(a), canonicalRequest(b));
  assert.throws(() =>
    canonicalRequest(new URL("https://example.com/query?x=1")),
  );
  const replay = acquisitionReplay([fixture], at);
  const url = new URL(
    "https://export.arxiv.org/api/query?max_results=20&start=0&search_query=all%3A%22coding%20agent%20execution%20feedback%22",
  );
  const response = await Effect.runPromise(
    Effect.flatMap(PublicHttpClient, (client) => client.get({ url })).pipe(
      Effect.provide(replay.layer),
    ),
  );
  assert.equal(response.body, fixture.body);
  replay.assertConsumed();
});
test("rights, expiry, digest, old query and ambiguous capture keys fail before execution", async () => {
  assert.throws(
    () => validateCapture({ ...fixture, body: fixture.body + "tampered" }, at),
    /digest/i,
  );
  assert.throws(
    () =>
      validateCapture(
        {
          ...fixture,
          slot: {
            ...fixture.slot,
            capture: { ...fixture.slot.capture, expiresAt: at },
          },
        },
        at,
      ),
    /expired/i,
  );
  assert.throws(
    () =>
      validateCapture(
        {
          ...fixture,
          slot: {
            ...fixture.slot,
            capture: { ...fixture.slot.capture, rightsVersion: "unknown" },
          },
        },
        at,
      ),
    /rights/i,
  );
  assert.throws(
    () =>
      validateCapture(
        {
          ...fixture,
          slot: {
            ...fixture.slot,
            query: { id: "public", text: "private learner alias" },
          },
        },
        at,
      ),
    /approved public wording/i,
  );
  assert.throws(() => acquisitionReplay([fixture, fixture], at), /duplicate/i);
  const replay = acquisitionReplay([fixture], at);
  assert.throws(() => replay.assertConsumed(), /Unused/);
  const changed = new URL(
    "https://export.arxiv.org/api/query?search_query=changed&start=0&max_results=20",
  );
  await assert.rejects(
    Effect.runPromise(
      Effect.flatMap(PublicHttpClient, (c) => c.get({ url: changed })).pipe(
        Effect.provide(replay.layer),
      ),
    ),
  );
  assert.throws(() => replay.assertConsumed(), /unexpected-request/);
});
test("simultaneous duplicate intent reserves once, interrupted attempt is unknown and never resent", async () => {
  const path = await mkdtemp(join(tmpdir(), "acquisition-journal-"));
  try {
    const journal = new AttemptJournal(path, "run-1");
    const results = await Promise.all([
      journal.reserve("case", "arm", fixture.slot, at),
      journal.reserve("case", "arm", fixture.slot, at),
    ]);
    assert.equal(results.filter(Boolean).length, 1);
    const resumed = new AttemptJournal(path, "run-1");
    assert.equal(await resumed.recover("case", "arm", fixture.slot), "unknown");
    assert.equal(await resumed.reserve("case", "arm", fixture.slot, at), false);
  } finally {
    await rm(path, { recursive: true, force: true });
  }
});
