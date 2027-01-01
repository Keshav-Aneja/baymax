import test from "node:test";
import assert from "node:assert/strict";
import { ModelInterpreter } from "../../../apps/backend/src/modules/user-preference-engine/adapters/model-interpreter.ts";
test("model adapter validates structured response and sends only the supplied instruction; malformed response rejected", async () => {
  let received: unknown;
  const mocked: typeof fetch = async (_url, init) => {
    received = JSON.parse(String(init?.body));
    return Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({
              changes: [{ kind: "depth", value: "advanced" }],
              warnings: [],
            }),
          },
        },
      ],
    });
  };
  const adapter = new ModelInterpreter(
    { baseUrl: "http://127.0.0.1:11434/v1", model: "local-test" },
    mocked,
  );
  assert.deepEqual(
    (await adapter.interpret("Prefer advanced material")).changes,
    [{ kind: "depth", value: "advanced" }],
  );
  assert.equal(
    (received as { messages: { role: string; content: string }[] }).messages.at(
      -1,
    )?.content,
    "Prefer advanced material",
  );
  const bad = new ModelInterpreter(
    { baseUrl: "https://example.invalid/v1", model: "test" },
    async () =>
      Response.json({
        choices: [
          {
            message: {
              content:
                '{"changes":[{"kind":"depth","value":"invalid"}],"warnings":[]}',
            },
          },
        ],
      }),
  );
  await assert.rejects(() => bad.interpret("advanced"));
});
