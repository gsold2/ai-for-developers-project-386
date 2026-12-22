import { defineConfig, devices } from "@playwright/test";

const apiURL = "http://127.0.0.1:18080";
const webURL = "http://localhost:15173";

function createEnv(overrides: Record<string, string>): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined) {
      env[key] = value;
    }
  }
  return { ...env, ...overrides };
}

export default defineConfig({
  testDir: "e2e",
  retries: 0,
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: webURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: [
    {
      command: "pnpm --filter @call-calendar/api exec node src/server.ts",
      env: createEnv({ PORT: "18080" }),
      url: `${apiURL}/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      stdout: "pipe",
    },
    {
      command: "pnpm --filter @call-calendar/web exec vite --port 15173",
      env: createEnv({ API_PROXY_TARGET: apiURL }),
      url: `${webURL}/`,
      reuseExistingServer: false,
      timeout: 60_000,
      stdout: "pipe",
    },
  ],
});
