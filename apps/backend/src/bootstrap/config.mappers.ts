import type { validateEnvironment } from "./config.validators.ts";
export function toRuntimeConfig(
  env: ReturnType<typeof validateEnvironment>,
  userToken: string,
) {
  return {
    treatment: env.BAYMAX_LEARNING_TREATMENT,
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
    search: {
      githubRawDocument: {
        authorized: env.BAYMAX_GITHUB_RAW_DOCUMENT_AUTHORIZED,
        dailyLimit: env.BAYMAX_GITHUB_RAW_DOCUMENT_DAILY_LIMIT,
        monthlyLimit: env.BAYMAX_GITHUB_RAW_DOCUMENT_MONTHLY_LIMIT,
      },
      githubDocument: {
        authorized: env.BAYMAX_GITHUB_DOCUMENT_AUTHORIZED,
        dailyLimit: env.BAYMAX_GITHUB_DOCUMENT_DAILY_LIMIT,
        monthlyLimit: env.BAYMAX_GITHUB_DOCUMENT_MONTHLY_LIMIT,
      },
      github: {
        authorized: env.BAYMAX_GITHUB_DISCOVERY_AUTHORIZED,
        dailyLimit: env.BAYMAX_GITHUB_DISCOVERY_DAILY_LIMIT,
        monthlyLimit: env.BAYMAX_GITHUB_DISCOVERY_MONTHLY_LIMIT,
      },
      hackernews: {
        authorized: env.BAYMAX_HACKERNEWS_AUTHORIZED,
        dailyLimit: env.BAYMAX_HACKERNEWS_DAILY_LIMIT,
        monthlyLimit: env.BAYMAX_HACKERNEWS_MONTHLY_LIMIT,
      },
      bluesky: {
        authorized: env.BAYMAX_BLUESKY_AUTHORIZED,
        dailyLimit: env.BAYMAX_BLUESKY_DAILY_LIMIT,
        monthlyLimit: env.BAYMAX_BLUESKY_MONTHLY_LIMIT,
      },
      ...(env.BAYMAX_CONTEXT7_KEY
        ? {
            context7: {
              authorized: env.BAYMAX_CONTEXT7_AUTHORIZED,
              dailyLimit: env.BAYMAX_CONTEXT7_DAILY_LIMIT,
              monthlyLimit: env.BAYMAX_CONTEXT7_MONTHLY_LIMIT,
              apiKey: env.BAYMAX_CONTEXT7_KEY,
            },
          }
        : {}),
      rssDiscovery: {
        authorized: env.BAYMAX_RSS_DISCOVERY_AUTHORIZED,
        dailyLimit: env.BAYMAX_RSS_DISCOVERY_DAILY_LIMIT,
        monthlyLimit: env.BAYMAX_RSS_DISCOVERY_MONTHLY_LIMIT,
      },

      acquisition: {
        authorized: env.BAYMAX_ACQUISITION_AUTHORIZED,
        dailyLimit: env.BAYMAX_ACQUISITION_DAILY_LIMIT,
        monthlyLimit: env.BAYMAX_ACQUISITION_MONTHLY_LIMIT,
        ...(env.BAYMAX_ACQUISITION_LOCAL_PARSERS_AUTHORIZED &&
        env.BAYMAX_ACQUISITION_PYTHON
          ? {
              localParsers: {
                pythonExecutable: env.BAYMAX_ACQUISITION_PYTHON,
                ...(env.BAYMAX_ACQUISITION_DOCLING_ARTIFACTS
                  ? {
                      doclingArtifacts:
                        env.BAYMAX_ACQUISITION_DOCLING_ARTIFACTS,
                    }
                  : {}),
              },
            }
          : {}),
        ...(env.BAYMAX_ACQUISITION_RENDER_AUTHORIZED &&
        env.BAYMAX_ACQUISITION_BROWSER_EXECUTABLE
          ? {
              renderBrowserExecutable:
                env.BAYMAX_ACQUISITION_BROWSER_EXECUTABLE,
            }
          : {}),
      },
      openalex: {
        authorized: env.BAYMAX_OPENALEX_AUTHORIZED,
        dailyLimit: env.BAYMAX_OPENALEX_DAILY_LIMIT,
        monthlyLimit: env.BAYMAX_OPENALEX_MONTHLY_LIMIT,
        ...(env.BAYMAX_OPENALEX_API_KEY
          ? { apiKey: env.BAYMAX_OPENALEX_API_KEY }
          : {}),
      },
      opencitations: {
        authorized: env.BAYMAX_OPENCITATIONS_AUTHORIZED,
        dailyLimit: env.BAYMAX_OPENCITATIONS_DAILY_LIMIT,
        monthlyLimit: env.BAYMAX_OPENCITATIONS_MONTHLY_LIMIT,
        ...(env.BAYMAX_OPENCITATIONS_TOKEN
          ? { token: env.BAYMAX_OPENCITATIONS_TOKEN }
          : {}),
      },
      scholarlyCrossref: {
        authorized: env.BAYMAX_SCHOLARLY_CROSSREF_AUTHORIZED,
        dailyLimit: env.BAYMAX_SCHOLARLY_CROSSREF_DAILY_LIMIT,
        monthlyLimit: env.BAYMAX_SCHOLARLY_CROSSREF_MONTHLY_LIMIT,
      },
      ...(env.BAYMAX_UNPAYWALL_CONTACT_EMAIL
        ? {
            unpaywall: {
              authorized: env.BAYMAX_UNPAYWALL_AUTHORIZED,
              dailyLimit: env.BAYMAX_UNPAYWALL_DAILY_LIMIT,
              monthlyLimit: env.BAYMAX_UNPAYWALL_MONTHLY_LIMIT,
              contactEmail: env.BAYMAX_UNPAYWALL_CONTACT_EMAIL,
            },
          }
        : {}),

      ...(env.BAYMAX_PURILI_PERSONAL_NONCOMMERCIAL_AUTHORIZED
        ? {
            purili: {
              authorized: true,
              dailyLimit: env.BAYMAX_PURILI_SEARCH_DAILY_LIMIT,
              monthlyLimit: env.BAYMAX_PURILI_SEARCH_MONTHLY_LIMIT,
            },
          }
        : {}),
      ...(env.BAYMAX_BRAVE_SEARCH_KEY
        ? {
            brave: {
              apiKey: env.BAYMAX_BRAVE_SEARCH_KEY,
              authorized: env.BAYMAX_BRAVE_SEARCH_AUTHORIZED,
              dailyLimit: env.BAYMAX_BRAVE_SEARCH_DAILY_LIMIT,
              monthlyLimit: env.BAYMAX_BRAVE_SEARCH_MONTHLY_LIMIT,
            },
          }
        : {}),
      ...(env.BAYMAX_EXA_SEARCH_KEY
        ? {
            exa: {
              apiKey: env.BAYMAX_EXA_SEARCH_KEY,
              authorized: env.BAYMAX_EXA_SEARCH_AUTHORIZED,
              dailyLimit: env.BAYMAX_EXA_SEARCH_DAILY_LIMIT,
              monthlyLimit: env.BAYMAX_EXA_SEARCH_MONTHLY_LIMIT,
            },
          }
        : {}),
      ...(env.BAYMAX_SEARXNG_SEARCH_ENDPOINT &&
      env.BAYMAX_SEARXNG_SEARCH_ENGINES
        ? {
            searxng: {
              endpoint: env.BAYMAX_SEARXNG_SEARCH_ENDPOINT,
              engines: env.BAYMAX_SEARXNG_SEARCH_ENGINES,
              authorized: env.BAYMAX_SEARXNG_SEARCH_AUTHORIZED,
              dailyLimit: env.BAYMAX_SEARXNG_SEARCH_DAILY_LIMIT,
              monthlyLimit: env.BAYMAX_SEARXNG_SEARCH_MONTHLY_LIMIT,
            },
          }
        : {}),
    },
    modelRoles: {
      ...(env.BAYMAX_CURRICULUM_PLANNER_MODEL_NAME
        ? { curriculumPlanner: env.BAYMAX_CURRICULUM_PLANNER_MODEL_NAME }
        : {}),
      ...(env.BAYMAX_EXPERT_MODEL_NAME
        ? { expert: env.BAYMAX_EXPERT_MODEL_NAME }
        : {}),
      ...(env.BAYMAX_REASONING_MODEL_NAME
        ? { reasoning: env.BAYMAX_REASONING_MODEL_NAME }
        : {}),
      ...(env.BAYMAX_TEACHING_MODEL_NAME
        ? { teaching: env.BAYMAX_TEACHING_MODEL_NAME }
        : {}),
      ...(env.BAYMAX_CRITIC_MODEL_NAME
        ? { critic: env.BAYMAX_CRITIC_MODEL_NAME }
        : {}),
    },
    model:
      env.BAYMAX_MODEL_URL && env.BAYMAX_MODEL_NAME
        ? {
            baseUrl: env.BAYMAX_MODEL_URL,
            model: env.BAYMAX_MODEL_NAME,
            timeoutMs: env.BAYMAX_MODEL_TIMEOUT_MS,
            ...(env.BAYMAX_MODEL_PROTOCOL
              ? { protocol: env.BAYMAX_MODEL_PROTOCOL }
              : {}),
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
