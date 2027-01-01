import { z } from "zod";
import { Id } from "@baymax/contracts/user-preference-engine";
const environment = z
  .object({
    BAYMAX_USER_TOKEN: z.string().min(24).optional(),
    BAYMAX_AGENT_TOKEN: z.string().min(24).optional(),
    BAYMAX_USER_ID: Id.default("local-learner"),
    BAYMAX_DATABASE_URL: z
      .string()
      .url()
      .refine(
        (value) => /^(postgresql|postgres):\/\//.test(value),
        "Use a PostgreSQL database URL",
      )
      .default("postgresql://baymax:baymax-local-only@127.0.0.1:5432/baymax"),
    BAYMAX_MODEL_URL: z.string().url().optional(),
    BAYMAX_MODEL_NAME: z.string().min(1).optional(),
    BAYMAX_MODEL_KEY: z.string().optional(),
    BAYMAX_RESEARCH_INPUT_MICROS_PER_MILLION: z.coerce
      .number()
      .int()
      .min(0)
      .max(100_000_000_000)
      .optional(),
    BAYMAX_RESEARCH_OUTPUT_MICROS_PER_MILLION: z.coerce
      .number()
      .int()
      .min(0)
      .max(100_000_000_000)
      .optional(),
    PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    BAYMAX_RESEARCH_INTERVAL_MINUTES: z.coerce
      .number()
      .int()
      .min(0)
      .max(1440)
      .default(0),
    BAYMAX_RESEARCH_MAINTENANCE_INTERVAL_MINUTES: z.coerce
      .number()
      .int()
      .min(0)
      .max(1440)
      .default(0),
    BAYMAX_DISCOVERY_INTERVAL_MINUTES: z.coerce
      .number()
      .int()
      .min(0)
      .max(1440)
      .default(0),
    BAYMAX_PLANNING_INTERVAL_MINUTES: z.coerce
      .number()
      .int()
      .min(0)
      .max(1440)
      .default(0),
    BAYMAX_CONSOLIDATION_INTERVAL_MINUTES: z.coerce
      .number()
      .min(0)
      .max(1440)
      .refine((value) => value === 0 || value >= 1)
      .default(60),
  })
  .refine(
    (config) =>
      (config.BAYMAX_RESEARCH_INPUT_MICROS_PER_MILLION === undefined) ===
      (config.BAYMAX_RESEARCH_OUTPUT_MICROS_PER_MILLION === undefined),
    { message: "Configure both research token prices" },
  )
  .refine(
    (config) =>
      Boolean(config.BAYMAX_MODEL_URL) === Boolean(config.BAYMAX_MODEL_NAME),
    { message: "Configure both model URL and name" },
  );
export function validateEnvironment(input: unknown) {
  return environment.parse(input);
}
