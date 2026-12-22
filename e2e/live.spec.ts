import { expect, test } from "@playwright/test"

// Served by playwright.config.ts.
const LIVE_URL = "http://127.0.0.1:4318"

// The live build has no demo data in it. With core failing every request but /api/me, each page
// still has to draw itself and say what went wrong.
const PAGES = [
  "new", "activity", "activity/1", "live", "sessions", "sessions/dm:a", "people", "permissions", "audit",
  "automations", "automations/1", "automations/new", "library", "library/1", "integrations", "integrations/feishu",
  "skills", "skills/team/a", "skills/new", "mcps", "mcps/a", "settings/account", "settings/usage", "settings/plans",
]
const ME = {
  user: { id: "u1", role: "owner", email: "owner@example.com", name: "Owner" }, auth_enabled: true,
  scopes: Object.fromEntries(["tasks", "automations", "skills", "resources", "integrations", "tools", "people", "permissions", "usage", "models", "sessions"].flatMap((s) => [[`${s}:read`, "all"], [`${s}:write`, "all"]])),
  features: { live: true }, plan_name: null, org_name: "Example", lang: "en", build: "test",
  nav: [{ group: "all", items: [...new Set(PAGES.map((p) => p.split("/")[0]))].map((id) => ({ id, href: `/${id}` })) }],
}

for (const path of PAGES) {
  test(`live /${path}`, async ({ page }) => {
    const crashes: string[] = []
    page.on("pageerror", (e) => crashes.push(e.message))
    page.on("console", (m) => { if (/TypeError|ReferenceError|not part of this build/.test(m.text())) crashes.push(m.text()) })
    await page.route(/\/(api|auth)\//, (route) => new URL(route.request().url()).pathname === "/api/me"
      ? route.fulfill({ json: ME }) : route.fulfill({ status: 404, json: { detail: "Not found" } }))
    await page.addInitScript(() => localStorage.setItem("hl-lang", "en"))
    await page.goto(`${LIVE_URL}/${path}`)
    await page.waitForLoadState("networkidle")
    await expect(page.getByText("Owner").first()).toBeAttached()
    await expect(page.getByText("Failed to load page")).toHaveCount(0)
    expect(crashes).toEqual([])
  })
}
