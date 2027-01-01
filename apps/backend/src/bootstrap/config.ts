import { randomBytes } from "node:crypto";
import { validateEnvironment } from "./config.validators.ts";
import { toRuntimeConfig } from "./config.mappers.ts";
export function readConfig(input: unknown) {
  const env = validateEnvironment(input);
  const token = env.BAYMAX_USER_TOKEN ?? randomBytes(32).toString("hex");
  return toRuntimeConfig(env, token, process.cwd());
}
