import { spawn } from "node:child_process";
import { once } from "node:events";
import { createTestDatabase } from "../tests/support/persistence/database.lifecycle.ts";

const database = await createTestDatabase();
try {
  const child = spawn(process.execPath, ["node_modules/@playwright/test/cli.js", "test", ...process.argv.slice(2)], {
    env: {...process.env, BAYMAX_DATABASE_URL: database.url},
    stdio: "inherit",
  });
  const [code, signal] = await once(child, "exit");
  process.exitCode = signal ? 1 : code ?? 1;
} finally {
  await database.close();
}
