import { defineConfig } from "@playwright/test";

const db = process.env.BAYMAX_DATABASE_URL;
if (!db)
  throw new Error(
    "Use npm run test:e2e to provision an isolated test database",
  );
const executablePath = process.env.BAYMAX_BROWSER_EXECUTABLE;
export default defineConfig({
  testDir: "./tests/e2e",
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 60000,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:5173",
    browserName: "chromium",
    trace: "retain-on-failure",
    launchOptions: executablePath
      ? {
          executablePath,
          args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
        }
      : {},
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
    {
      name: "mobile",
      use: {
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: [
    {
      command: "npm run start -w @baymax/backend",
      url: "http://127.0.0.1:3002/api/health",
      reuseExistingServer: false,
      timeout: 90000,
      env: {
        PORT: "3002",
        BAYMAX_USER_ID: "learning-browser-user",
        BAYMAX_USER_TOKEN: "synthetic-learning-browser-token-0000",
        BAYMAX_DATABASE_URL: db,
        BAYMAX_CONSOLIDATION_INTERVAL_MINUTES: "0",
        BAYMAX_LEARNING_TREATMENT: "phase06",
      },
    },
    {
      command:
        "npm run preview -w @baymax/frontend -- --host 127.0.0.1 --port 5174 --strictPort",
      url: "http://127.0.0.1:5174",
      reuseExistingServer: false,
      timeout: 90000,
      env: { BAYMAX_API_PORT: "3002" },
    },
    {
      command: "npm run start -w @baymax/backend",
      url: "http://127.0.0.1:3001/api/health",
      reuseExistingServer: false,
      timeout: 90000,
      env: {
        BAYMAX_USER_TOKEN: "synthetic-browser-user-token-000000000",
        BAYMAX_AGENT_TOKEN: "synthetic-browser-agent-token-00000000",
        BAYMAX_DATABASE_URL: db,
        BAYMAX_CONSOLIDATION_INTERVAL_MINUTES: "0",
      },
    },
    {
      command:
        "npm run preview -w @baymax/frontend -- --host 127.0.0.1 --port 5173 --strictPort",
      url: "http://127.0.0.1:5173",
      reuseExistingServer: false,
      timeout: 90000,
    },
  ],
});
