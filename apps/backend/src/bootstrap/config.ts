import { z } from "zod";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { Id } from "@baymax/contracts/user-preference-engine";
const environment = z
  .object({
    BAYMAX_USER_TOKEN: z.string().min(24).optional(),
    BAYMAX_AGENT_TOKEN: z.string().min(24).optional(),
    BAYMAX_USER_ID: Id.default("local-learner"),
    BAYMAX_DB_PATH: z.string().min(1).default("data/baymax.sqlite"),
    BAYMAX_MODEL_URL: z.string().url().optional(),
    BAYMAX_MODEL_NAME: z.string().min(1).optional(),
    BAYMAX_MODEL_KEY: z.string().optional(),
    PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    BAYMAX_CONSOLIDATION_INTERVAL_MINUTES: z.coerce
      .number()
      .min(0)
      .max(1440)
      .refine((value) => value === 0 || value >= 1)
      .default(60),
  })
  .refine(
    (config) =>
      Boolean(config.BAYMAX_MODEL_URL) === Boolean(config.BAYMAX_MODEL_NAME),
    { message: "Configure both model URL and name" },
  );
export function readConfig(input: unknown) {
  const env = environment.parse(input);
  return {
    userId: env.BAYMAX_USER_ID,
    userToken: env.BAYMAX_USER_TOKEN ?? randomBytes(32).toString("hex"),
    ...(env.BAYMAX_AGENT_TOKEN === undefined
      ? {}
      : { agentToken: env.BAYMAX_AGENT_TOKEN }),
    generatedToken: env.BAYMAX_USER_TOKEN === undefined,
    dbPath: resolve(env.BAYMAX_DB_PATH),
    port: env.PORT,
    interval: env.BAYMAX_CONSOLIDATION_INTERVAL_MINUTES,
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
