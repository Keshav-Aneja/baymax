import { researchSchedule } from "@baymax/research-curation-engine/scheduler";
import { discoverySchedule } from "@baymax/knowledge-opportunity-engine/scheduler";
import { Effect, Fiber } from "effect";
import { consolidationSchedule } from "@baymax/user-preference-engine/scheduler";
import { readConfig } from "./bootstrap/config.ts";
import { createRuntime } from "./bootstrap/runtime.ts";
import { createServer } from "./server.ts";

const config = readConfig(process.env);
const runtime = createRuntime(
  config.databaseUrl,
  config.model,
  undefined,
  undefined,
  config.search,
  undefined,
  config.treatment,
  undefined,
  undefined,
  undefined,
  config.modelRoles,
);
const app = createServer(runtime, config);
try {
  await runtime.runtime();
  await app.listen({ host: "127.0.0.1", port: config.port });
} catch (cause) {
  await runtime.dispose();
  throw cause;
}
if (config.generatedToken)
  process.stdout.write(
    "Local session token (paste into the browser): " + config.userToken + "\n",
  );
await Effect.runPromise(
  Effect.logInfo("Baymax API started", {
    host: "127.0.0.1",
    port: config.port,
  }),
);
const schedule = runtime.runFork(
  consolidationSchedule(config.userId, config.interval),
);
const monitoring = runtime.runFork(
  discoverySchedule(config.userId, config.discoveryInterval, {
    mode: "continuous",
    maxSources: 10,
  }),
);
const planning = runtime.runFork(
  discoverySchedule(config.userId, config.planningInterval, {
    mode: "personalized",
    maxMinutes: 15,
    maxQueries: 10,
    maxExternalQueries: 0,
    useModel: false,
  }),
);
const researchMaintenance = runtime.runFork(
  researchSchedule(
    config.userId,
    config.researchMaintenanceInterval,
    "continuous",
  ),
);
const research = runtime.runFork(
  researchSchedule(config.userId, config.researchInterval, "personalized"),
);
let stopping = false;
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => {
    if (stopping) return;
    stopping = true;
    void (async () => {
      await Effect.runPromise(
        Effect.all(
          [
            Fiber.interrupt(schedule),
            Fiber.interrupt(monitoring),
            Fiber.interrupt(planning),
            Fiber.interrupt(research),
            Fiber.interrupt(researchMaintenance),
          ],
          { concurrency: "unbounded" },
        ),
      );
      await app.close();
      await runtime.dispose();
    })().catch((error) => {
      process.stderr.write(String(error) + "\n");
      process.exitCode = 1;
    });
  });
}
