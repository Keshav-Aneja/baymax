import type { validateEnvironment } from "./config.validators.ts";
export function toRuntimeConfig(
  env: ReturnType<typeof validateEnvironment>,
  userToken: string,
) {
  return {
    userId: env.BAYMAX_USER_ID,
    userToken: userToken,
    ...(env.BAYMAX_AGENT_TOKEN === undefined
      ? {}
      : { agentToken: env.BAYMAX_AGENT_TOKEN }),
    generatedToken: env.BAYMAX_USER_TOKEN === undefined,
    databaseUrl: env.BAYMAX_DATABASE_URL,
    port: env.PORT,
    interval: env.BAYMAX_CONSOLIDATION_INTERVAL_MINUTES,
    researchInterval: env.BAYMAX_RESEARCH_INTERVAL_MINUTES,
    researchMaintenanceInterval:
      env.BAYMAX_RESEARCH_MAINTENANCE_INTERVAL_MINUTES,
    discoveryInterval: env.BAYMAX_DISCOVERY_INTERVAL_MINUTES,
    planningInterval: env.BAYMAX_PLANNING_INTERVAL_MINUTES,
    model:
      env.BAYMAX_MODEL_URL && env.BAYMAX_MODEL_NAME
        ? {
            baseUrl: env.BAYMAX_MODEL_URL,
            model: env.BAYMAX_MODEL_NAME,
            ...(env.BAYMAX_RESEARCH_INPUT_MICROS_PER_MILLION !== undefined &&
            env.BAYMAX_RESEARCH_OUTPUT_MICROS_PER_MILLION !== undefined
              ? {
                  researchPricing: {
                    inputMicrosPerMillion:
                      env.BAYMAX_RESEARCH_INPUT_MICROS_PER_MILLION,
                    outputMicrosPerMillion:
                      env.BAYMAX_RESEARCH_OUTPUT_MICROS_PER_MILLION,
                  },
                }
              : {}),
            ...(env.BAYMAX_MODEL_KEY === undefined
              ? {}
              : { apiKey: env.BAYMAX_MODEL_KEY }),
          }
        : undefined,
  };
}
