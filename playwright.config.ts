import { defineConfig, devices } from "@playwright/test";

const firefoxProfileRoot = process.env.RODNOE_PLAYWRIGHT_FIREFOX_HOME;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  workers: process.env.CI ? 1 : 3,
  timeout: process.env.CI ? 60_000 : 30_000,
  reporter: "list",
  use: { baseURL: "http://127.0.0.1:4173", trace: "retain-on-failure" },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        channel: "chromium",
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: "firefox",
      use: {
        ...devices["Desktop Firefox"],
        viewport: { width: 1440, height: 900 },
        launchOptions: firefoxProfileRoot
          ? { env: { ...process.env, CFFIXED_USER_HOME: firefoxProfileRoot } }
          : undefined,
      },
    },
    {
      name: "webkit",
      use: {
        ...devices["Desktop Safari"],
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
  webServer: [
    {
      command:
        "pnpm exec vite preview --outDir ../../dist/demo --host 127.0.0.1 --port 4173 --strictPort --bypass-lock",
      url: "http://127.0.0.1:4173",
      reuseExistingServer: !process.env.CI,
    },
    {
      command:
        "pnpm exec vite preview --outDir ../../dist/web --host 127.0.0.1 --port 4174 --strictPort --bypass-lock",
      url: "http://127.0.0.1:4174",
      reuseExistingServer: !process.env.CI,
    },
  ],
});
