import fs from "node:fs";
import { defineConfig, devices } from "@playwright/test";

/**
 * Two modes, selected with AURA_E2E_MODE:
 *  - mock (default, `npm run e2e`): the app with the in-browser MSW API.
 *  - http (`npm run e2e:http`): the real FastAPI backend (fresh SQLite db and storage) plus the web app built in http mode.
 * Servers are always started by Playwright (`reuseExistingServer: false`), so ports 3000 (and 8000 in http mode) must be free.
 * Chromium: set PW_CHROMIUM_PATH to use a specific binary; otherwise /opt/pw-browsers/chromium is used if it exists,
 * else Playwright's own browser (`npx playwright install chromium`).
 */
const mode = process.env.AURA_E2E_MODE === "http" ? "http" : "mock";
const executablePath = process.env.PW_CHROMIUM_PATH ?? (fs.existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);

const API_PORT = 8000;
const WEB_PORT = 3000;
const apiEnv = {
  ALLOW_DEMO_AUTH: "true",
  SEED_DEMO_SUBJECT: "true",
  AI_PROVIDER: "heuristic",
  IMAGE_SIGNING_SECRET: "dev-insecure-signing-secret",
  CORS_ORIGINS: `http://localhost:${WEB_PORT}`,
  DATABASE_URL: "sqlite:///./.tmp-e2e.db",
  STORAGE_DIR: "./.tmp-e2e-storage",
};
const httpWebEnv = {
  NEXT_PUBLIC_API_MODE: "http",
  NEXT_PUBLIC_DEMO_LOGIN: "true",
  NEXT_PUBLIC_API_BASE_URL: `http://localhost:${API_PORT}/api`,
  NEXT_DIST_DIR: ".next-http",
};

const webServer =
  mode === "http"
    ? [
        {
          // cwd is the repository root so `backend` and `aura_core` import; the db and storage start empty each run.
          command: `rm -rf .tmp-e2e.db .tmp-e2e-storage && ${process.env.PYTHON ?? "python"} -m uvicorn backend.app.main:app --port ${API_PORT}`,
          cwd: "..",
          url: `http://localhost:${API_PORT}/api/health`,
          env: apiEnv,
          reuseExistingServer: false,
          timeout: 60_000,
        },
        {
          command: "npm run build && npm run start",
          url: `http://localhost:${WEB_PORT}`,
          env: httpWebEnv,
          reuseExistingServer: false,
          timeout: 240_000,
        },
      ]
    : [
        {
          command: "npm run build && npm run start",
          url: `http://localhost:${WEB_PORT}`,
          reuseExistingServer: false,
          timeout: 240_000,
        },
      ];

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 60_000,
  workers: 1,
  reporter: "list",
  webServer,
  use: { baseURL: `http://localhost:${WEB_PORT}`, trace: "off" },
  projects: [
    {
      name: mode === "http" ? "http" : "chromium",
      use: { ...devices["Desktop Chrome"], launchOptions: { executablePath } },
    },
  ],
});
