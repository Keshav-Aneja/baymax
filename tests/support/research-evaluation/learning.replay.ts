import assert from "node:assert/strict";
import { Effect, Layer } from "effect";
import { PublicHttpClient } from "@baymax/clients/http";

export const leadUrl = (id: string) => `https://doi.org/${id}`;
export const paperUrl = (id: string) => `https://arxiv.org/abs/${id}`;
const xml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

export function learningReplay(
  topic: string,
  leads: readonly { id: string; title: string }[],
  papers: readonly { id: string; title: string; text: string }[],
  expectEmptyArxiv = false,
) {
  const expected = new Map<
    string,
    { params: Record<string, string>; body: string }
  >();
  if (leads.length)
    expected.set("https://api.crossref.org/works", {
      params: { "query.bibliographic": topic, rows: "20", cursor: "*" },
      body: JSON.stringify({
        message: {
          items: leads.map((lead) => ({ DOI: lead.id, title: [lead.title] })),
        },
      }),
    });
  if (papers.length || expectEmptyArxiv)
    expected.set("https://export.arxiv.org/api/query", {
      params: { search_query: `all:"${topic}"`, start: "0", max_results: "20" },
      body: `<feed xmlns="http://www.w3.org/2005/Atom">${papers.map((paper) => `<entry><id>${xml(paperUrl(paper.id))}</id><title>${xml(paper.title)}</title><link rel="alternate" href="${xml(paperUrl(paper.id))}"/><summary>${xml(paper.text)}</summary><published>2027-01-01T00:00:00Z</published><author><name>Synthetic Author</name></author></entry>`).join("")}</feed>`,
    });
  const calls: string[] = [];
  const failures: string[] = [];
  const layer = Layer.succeed(PublicHttpClient, {
    get: ({ url }) =>
      Effect.sync(() => {
        const call = url.toString();
        calls.push(call);
        try {
          const key = url.origin + url.pathname;
          const match = expected.get(key);
          assert.ok(match, `Unexpected or duplicate request: ${call}`);
          assert.equal(url.hash, "", `Unexpected fragment: ${call}`);
          const actual = [...url.searchParams.entries()].sort(([a], [b]) =>
            a.localeCompare(b),
          );
          const params = Object.entries(match.params).sort(([a], [b]) =>
            a.localeCompare(b),
          );
          assert.deepEqual(actual, params, `Unexpected query: ${call}`);
          expected.delete(key);
          return { status: 200 as const, body: match.body };
        } catch (error) {
          failures.push(String(error));
          throw error;
        }
      }),
  });
  return {
    layer,
    calls,
    assertConsumed() {
      assert.deepEqual(failures, [], "Replay received invalid requests");
      assert.deepEqual(
        [...expected.keys()],
        [],
        "Replay requests were not consumed",
      );
    },
  };
}
