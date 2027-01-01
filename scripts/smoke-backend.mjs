import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { createTestDatabase } from "../tests/support/persistence/database.lifecycle.ts";
const database = await createTestDatabase();
const token = "synthetic-smoke-token-000000000000";
const port = String(19001);
let child;
const windows = process.platform === "win32";
async function start() {
  const entry = windows
    ? [
        "--import",
        "./tests/support/backend/windows-shutdown.mjs",
        "apps/backend/dist/index.js",
      ]
    : ["apps/backend/dist/index.js"];
  child = spawn(process.execPath, entry, {
    env: {
      ...process.env,
      PORT: port,
      BAYMAX_USER_TOKEN: token,
      BAYMAX_DATABASE_URL: database.url,
      BAYMAX_CONSOLIDATION_INTERVAL_MINUTES: "60",
      BAYMAX_DISCOVERY_INTERVAL_MINUTES: "60",
      BAYMAX_PLANNING_INTERVAL_MINUTES: "60",
      BAYMAX_RESEARCH_MAINTENANCE_INTERVAL_MINUTES: "60",
    },
    stdio: windows ? ["inherit", "inherit", "inherit", "ipc"] : "inherit",
  });
  for (let attempt = 0; attempt < 100; attempt++) {
    if (child.exitCode !== null) throw Error("Backend exited during startup");
    try {
      const response = await fetch(
        "http://127.0.0.1:" + port + "/api/v1/context",
        { headers: { authorization: "Bearer " + token } },
      );
      if (response.ok) {
        const context = await response.json();
        const discoveryResponse = await fetch(
          "http://127.0.0.1:" + port + "/api/v1/knowledge/orchestration/runs",
          { headers: { authorization: "Bearer " + token } },
        );
        const researchResponse = await fetch(
          "http://127.0.0.1:" + port + "/api/v1/research/cycles",
          { headers: { authorization: "Bearer " + token } },
        );
        if (discoveryResponse.ok && researchResponse.ok) {
          const researchCycles = await researchResponse.json();
          const runs = await discoveryResponse.json();
          if (
            context.profile.consolidation &&
            researchCycles.some(
              (cycle) =>
                cycle.request.mode === "continuous" &&
                cycle.status === "completed",
            ) &&
            ["continuous", "personalized"].every((mode) =>
              runs.some(
                (run) => run.mode === mode && run.status === "succeeded",
              ),
            )
          )
            return context.profile.version;
        }
      }
    } catch (error) {
      if (!(error instanceof TypeError)) throw error;
    }
    await delay(100);
  }
  throw Error("Timed out waiting for scheduled consolidation and discovery");
}
async function stop() {
  if (!child || child.exitCode !== null) return;
  const exit = once(child, "exit");
  if (windows) child.send("shutdown");
  else child.kill("SIGTERM");
  const [code, signal] = await exit;
  assert.equal(signal, null);
  assert.equal(code, 0);
}
try {
  const first = await start();
  assert.equal(first, 1);
  await stop();
  assert.equal(await start(), first);
  await stop();
  console.log(
    "Compiled backend startup, scheduler, shutdown, and restart passed",
  );
} finally {
  if (child?.exitCode === null) child.kill("SIGKILL");
  await database.close();
}
