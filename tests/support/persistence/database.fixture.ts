import type { TestContext } from "node:test";
import { createTestDatabase } from "./database.lifecycle.ts";

export async function isolatedDatabase(context: TestContext): Promise<string> {
  const fixture = await createTestDatabase();
  context.after(() => fixture.close());
  return fixture.url;
}
