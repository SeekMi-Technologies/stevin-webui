import { defineConfig } from "@playwright/test"

const PORT = 4319

// The demo build, so the pages run without a core and never touch real data. CHROME_PATH uses a
// Chrome already on the machine instead of Playwright's own.
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
  },
  webServer: {
    command: `npx vite build --outDir dist-demo && npx vite preview --outDir dist-demo --host 127.0.0.1 --port ${PORT} --strictPort`,
    env: { VITE_AUTH_MODE: "demo" },
    url: `http://127.0.0.1:${PORT}`,
    timeout: 120_000,
  },
})
