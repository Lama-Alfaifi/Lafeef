import { defineConfig, devices } from "@playwright/test";

/**
 * E2E smoke harness. Specs run against a local production server with dummy
 * Firebase config and mocked API responses, so they need no real project.
 * Local run: `npm run build && npx playwright install chromium && npm run test:e2e`
 * Set E2E_BASE_URL to test an already-running server instead.
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3100";

export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "npm run start -- --port 3100 --hostname 127.0.0.1",
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
        env: {
          NEXT_PUBLIC_FIREBASE_API_KEY: "dummy-api-key",
          NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "demo-lafeef.firebaseapp.com",
          NEXT_PUBLIC_FIREBASE_PROJECT_ID: "demo-lafeef",
          NEXT_PUBLIC_FIREBASE_APP_ID: "1:123456789012:web:abcdef123456",
        },
      },
});
