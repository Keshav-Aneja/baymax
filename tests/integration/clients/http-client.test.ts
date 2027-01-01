import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { Effect, Either } from "effect";
import { HttpClient, httpClientLayer } from "@baymax/clients/http";

test("shared HTTP service sends a real local request and validates status", async () => {
  const server = createServer((req, res) => {
    if (req.url === "/success") {
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({ method: req.method, auth: req.headers.authorization }),
      );
    } else {
      res.statusCode = 503;
      res.end("internal detail");
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  try {
    const run = (path: string) =>
      Effect.runPromise(
        Effect.either(
          Effect.flatMap(HttpClient, (client) =>
            client.requestJson({
              url: new URL("http://127.0.0.1:" + address.port + path),
              method: "GET",
              headers: { Authorization: "Bearer synthetic" },
            }),
          ).pipe(Effect.provide(httpClientLayer())),
        ),
      );
    const success = await run("/success");
    assert.ok(Either.isRight(success));
    assert.deepEqual(success.right, {
      method: "GET",
      auth: "Bearer synthetic",
    });
    const failure = await run("/failure");
    assert.ok(Either.isLeft(failure));
    assert.equal(failure.left.kind, "http-status");
    assert.equal(failure.left.status, 503);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});
