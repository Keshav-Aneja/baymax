import { z } from "zod";
import { Id } from "@baymax/contracts/user-preference-engine";
const searchLimit = z.coerce.number().int().min(0).max(1000).default(0);
const approved = z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true");
const endpoint = z
  .string()
  .url()
  .refine((value) => {
    const url = new URL(value);
    return (
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      (url.protocol === "https:" ||
        (url.protocol === "http:" &&
          ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)))
    );
  }, "Use an approved HTTPS or loopback search endpoint without credentials or parameters");
const environment = z
  .object({
    BAYMAX_LEARNING_TREATMENT: z.enum(["legacy", "phase06"]).default("legacy"),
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
    BAYMAX_PURILI_PERSONAL_NONCOMMERCIAL_AUTHORIZED: approved,
    BAYMAX_PURILI_SEARCH_DAILY_LIMIT: searchLimit,
    BAYMAX_PURILI_SEARCH_MONTHLY_LIMIT: searchLimit,
    BAYMAX_BRAVE_SEARCH_KEY: z.string().min(1).optional(),
    BAYMAX_BRAVE_SEARCH_AUTHORIZED: approved,
    BAYMAX_BRAVE_SEARCH_DAILY_LIMIT: searchLimit,
    BAYMAX_BRAVE_SEARCH_MONTHLY_LIMIT: searchLimit,
    BAYMAX_EXA_SEARCH_KEY: z.string().min(1).optional(),
    BAYMAX_EXA_SEARCH_AUTHORIZED: approved,
    BAYMAX_EXA_SEARCH_DAILY_LIMIT: searchLimit,
    BAYMAX_EXA_SEARCH_MONTHLY_LIMIT: searchLimit,
    BAYMAX_SEARXNG_SEARCH_ENDPOINT: endpoint.optional(),
    BAYMAX_SEARXNG_SEARCH_ENGINES: z
      .string()
      .regex(/^[a-zA-Z0-9_ ,.-]+$/)
      .max(200)
      .optional(),
    BAYMAX_SEARXNG_SEARCH_AUTHORIZED: approved,
    BAYMAX_SEARXNG_SEARCH_DAILY_LIMIT: searchLimit,
    BAYMAX_SEARXNG_SEARCH_MONTHLY_LIMIT: searchLimit,
    BAYMAX_GITHUB_RAW_DOCUMENT_AUTHORIZED: approved,
    BAYMAX_GITHUB_RAW_DOCUMENT_DAILY_LIMIT: searchLimit,
    BAYMAX_GITHUB_RAW_DOCUMENT_MONTHLY_LIMIT: searchLimit,
    BAYMAX_GITHUB_DOCUMENT_AUTHORIZED: approved,
    BAYMAX_GITHUB_DOCUMENT_DAILY_LIMIT: searchLimit,
    BAYMAX_GITHUB_DOCUMENT_MONTHLY_LIMIT: searchLimit,
    BAYMAX_GITHUB_DISCOVERY_AUTHORIZED: approved,
    BAYMAX_GITHUB_DISCOVERY_DAILY_LIMIT: searchLimit,
    BAYMAX_GITHUB_DISCOVERY_MONTHLY_LIMIT: searchLimit,
    BAYMAX_HACKERNEWS_AUTHORIZED: approved,
    BAYMAX_HACKERNEWS_DAILY_LIMIT: searchLimit,
    BAYMAX_HACKERNEWS_MONTHLY_LIMIT: searchLimit,
    BAYMAX_BLUESKY_AUTHORIZED: approved,
    BAYMAX_BLUESKY_DAILY_LIMIT: searchLimit,
    BAYMAX_BLUESKY_MONTHLY_LIMIT: searchLimit,
    BAYMAX_CONTEXT7_AUTHORIZED: approved,
    BAYMAX_CONTEXT7_DAILY_LIMIT: searchLimit,
    BAYMAX_CONTEXT7_MONTHLY_LIMIT: searchLimit,
    BAYMAX_RSS_DISCOVERY_AUTHORIZED: approved,
    BAYMAX_RSS_DISCOVERY_DAILY_LIMIT: searchLimit,
    BAYMAX_RSS_DISCOVERY_MONTHLY_LIMIT: searchLimit,
    BAYMAX_CONTEXT7_KEY: z.string().min(1).optional(),
    BAYMAX_ACQUISITION_AUTHORIZED: approved,
    BAYMAX_ACQUISITION_LOCAL_PARSERS_AUTHORIZED: approved,
    BAYMAX_ACQUISITION_PYTHON: z.string().min(1).optional(),
    BAYMAX_ACQUISITION_DOCLING_ARTIFACTS: z.string().min(1).optional(),
    BAYMAX_ACQUISITION_RENDER_AUTHORIZED: approved,
    BAYMAX_ACQUISITION_BROWSER_EXECUTABLE: z.string().min(1).optional(),
    BAYMAX_ACQUISITION_DAILY_LIMIT: searchLimit,
    BAYMAX_ACQUISITION_MONTHLY_LIMIT: searchLimit,
    BAYMAX_OPENALEX_AUTHORIZED: approved,
    BAYMAX_OPENALEX_DAILY_LIMIT: searchLimit,
    BAYMAX_OPENALEX_MONTHLY_LIMIT: searchLimit,
    BAYMAX_OPENCITATIONS_AUTHORIZED: approved,
    BAYMAX_OPENCITATIONS_DAILY_LIMIT: searchLimit,
    BAYMAX_OPENCITATIONS_MONTHLY_LIMIT: searchLimit,
    BAYMAX_UNPAYWALL_AUTHORIZED: approved,
    BAYMAX_UNPAYWALL_DAILY_LIMIT: searchLimit,
    BAYMAX_UNPAYWALL_MONTHLY_LIMIT: searchLimit,
    BAYMAX_SCHOLARLY_CROSSREF_AUTHORIZED: approved,
    BAYMAX_SCHOLARLY_CROSSREF_DAILY_LIMIT: searchLimit,
    BAYMAX_SCHOLARLY_CROSSREF_MONTHLY_LIMIT: searchLimit,
    BAYMAX_OPENALEX_API_KEY: z.string().min(1).optional(),
    BAYMAX_OPENCITATIONS_TOKEN: z.string().min(1).optional(),
    BAYMAX_UNPAYWALL_CONTACT_EMAIL: z.string().email().optional(),
    BAYMAX_MODEL_URL: z.string().url().optional(),
    BAYMAX_MODEL_NAME: z.string().min(1).optional(),
    BAYMAX_CURRICULUM_PLANNER_MODEL_NAME: z.string().min(1).optional(),
    BAYMAX_EXPERT_MODEL_NAME: z.string().min(1).optional(),
    BAYMAX_REASONING_MODEL_NAME: z.string().min(1).optional(),
    BAYMAX_TEACHING_MODEL_NAME: z.string().min(1).optional(),
    BAYMAX_CRITIC_MODEL_NAME: z.string().min(1).optional(),
    BAYMAX_MODEL_KEY: z.string().optional(),
    BAYMAX_MODEL_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(1000)
      .max(120000)
      .default(120000),
    BAYMAX_MODEL_PROTOCOL: z.enum(["openai", "deepseek"]).optional(),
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
  )
  .refine(
    (config) =>
      !(
        config.BAYMAX_CURRICULUM_PLANNER_MODEL_NAME ||
        config.BAYMAX_EXPERT_MODEL_NAME ||
        config.BAYMAX_REASONING_MODEL_NAME ||
        config.BAYMAX_TEACHING_MODEL_NAME ||
        config.BAYMAX_CRITIC_MODEL_NAME
      ) || Boolean(config.BAYMAX_MODEL_URL && config.BAYMAX_MODEL_NAME),
    { message: "Model roles require a configured shared provider" },
  );
export function validateEnvironment(input: unknown) {
  return environment.parse(input);
}
