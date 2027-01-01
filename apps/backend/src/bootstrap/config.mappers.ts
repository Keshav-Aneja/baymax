import { resolve } from "node:path";
import type { validateEnvironment } from "./config.validators.ts";
export function toRuntimeConfig(
  env: ReturnType<typeof validateEnvironment>,
  userToken: string,
  baseDirectory: string,
) {
  return {
    userId: env.BAYMAX_USER_ID,
    userToken: userToken,
    ...(env.BAYMAX_AGENT_TOKEN === undefined
      ? {}
      : { agentToken: env.BAYMAX_AGENT_TOKEN }),
    generatedToken: env.BAYMAX_USER_TOKEN === undefined,
    dbPath: resolve(baseDirectory, env.BAYMAX_DB_PATH),
    port: env.PORT,
    interval: env.BAYMAX_CONSOLIDATION_INTERVAL_MINUTES,
    discoveryInterval: env.BAYMAX_DISCOVERY_INTERVAL_MINUTES,
    planningInterval: env.BAYMAX_PLANNING_INTERVAL_MINUTES,
    model:
      env.BAYMAX_MODEL_URL && env.BAYMAX_MODEL_NAME
        ? {
            baseUrl: env.BAYMAX_MODEL_URL,
            model: env.BAYMAX_MODEL_NAME,
            ...(env.BAYMAX_MODEL_KEY === undefined
              ? {}
              : { apiKey: env.BAYMAX_MODEL_KEY }),
          }
        : undefined,
  };
}
