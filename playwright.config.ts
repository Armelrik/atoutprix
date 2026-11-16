import { defineConfig, devices } from "@playwright/test";
const port = Number(process.env.PLAYWRIGHT_PORT || 3000);
const baseURL = `http://127.0.0.1:${port}`;
export default defineConfig({
  testDir: "./tests/e2e",
  use: { baseURL },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npm run dev -- --hostname 127.0.0.1 --port ${port}`,
    url: baseURL,
    reuseExistingServer: false,
    env: {
      PLAYWRIGHT_ISOLATED: "1",
      PROCUREMENT_ENABLED: "true",
      PURCHASE_REQUESTS_ENABLED: "true",
      NEXTAUTH_URL: baseURL,
      DATABASE_URL: "",
      DIRECT_URL: "",
      NEXTAUTH_SECRET: "",
      EMAIL_SERVER: "",
      EMAIL_FROM: "",
    },
  },
});
