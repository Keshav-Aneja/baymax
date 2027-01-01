import test from "node:test";
import assert from "node:assert/strict";
import { Effect } from "effect";
import { PublicHttpClient } from "@baymax/clients/http";
import {
  learningReplay,
  leadUrl,
  paperUrl,
} from "../../support/research-evaluation/learning.replay.ts";

const request = (replay: ReturnType<typeof learningReplay>, url: string) =>
  Effect.runPromise(
    Effect.flatMap(PublicHttpClient, (client) =>
      client.get({ url: new URL(url) }),
    ).pipe(Effect.provide(replay.layer)),
  );
test("replays both providers in either order with encoded query parameters", async () => {
  const replay = learningReplay(
    "A & B",
    [{ id: "10.1234/a", title: "Lead" }],
    [{ id: "2401.00001v1", title: "Paper", text: "A & B" }],
  );
  const paper = await request(
    replay,
    "https://export.arxiv.org/api/query?max_results=20&start=0&search_query=all%3A%22A+%26+B%22",
  );
  assert.match(paper.body, /A &amp; B/);
  const lead = await request(
    replay,
    "https://api.crossref.org/works?cursor=%2A&rows=20&query.bibliographic=A%20%26%20B",
  );
  assert.match(lead.body, /10.1234\/a/);
  assert.equal(leadUrl("10.1234/a"), "https://doi.org/10.1234/a");
  assert.equal(paperUrl("2401.00001v1"), "https://arxiv.org/abs/2401.00001v1");
  replay.assertConsumed();
});
test("rejects missing, changed, duplicate and unexpected requests", async () => {
  const missing = learningReplay(
    "topic",
    [{ id: "10.1234/a", title: "A" }],
    [],
  );
  assert.throws(() => missing.assertConsumed());
  const bad = learningReplay("topic", [{ id: "10.1234/a", title: "A" }], []);
  await assert.rejects(
    request(
      bad,
      "https://api.crossref.org/works?query.bibliographic=topic&rows=19&cursor=*",
    ),
  );
  assert.throws(() => bad.assertConsumed());
  const empty = learningReplay("topic", [], [], true);
  const url =
    "https://export.arxiv.org/api/query?search_query=all%3A%22topic%22&start=0&max_results=20";
  await request(empty, url);
  empty.assertConsumed();
  await assert.rejects(request(empty, url));
  assert.throws(() => empty.assertConsumed());
});
