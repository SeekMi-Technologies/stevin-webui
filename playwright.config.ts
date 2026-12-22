import { defineConfig } from "@playwright/test"

const PORT = 4319
const LIVE_URL = "http://127.0.0.1:4318"
const serve = (outDir: string, port: string) => `npx vite build --outDir ${outDir} && npx vite preview --outDir ${outDir} --host 127.0.0.1 --port ${port} --strictPort --bypass-lock`

// The pages run without a core and never touch real data: the demo build answers itself, and the
// live build's requests are answered in the test (e2e/live.spec.ts). CHROME_PATH uses a
// Chrome already on the machine instead of Playwright's own.
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // These tests gate every org rollout: one retry on CI, and a trace of what failed.
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "retain-on-failure",
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
  },
  webServer: [
    { command: serve("dist-demo", String(PORT)), env: { VITE_AUTH_MODE: "demo" }, url: `http://127.0.0.1:${PORT}`, timeout: 120_000 },
    { command: serve("dist-live", "4318"), env: { VITE_AUTH_MODE: "live" }, url: LIVE_URL, timeout: 120_000 },
  ],
})
