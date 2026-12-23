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

test("cancelling while invited addresses are checked sends nothing", async ({ page }) => {
  const invited: string[] = []
  let answer = () => {}
  const asked = new Promise<void>((resolve) => {
    void page.route(/\/(api|auth)\//, async (route) => {
      const url = new URL(route.request().url())
      const people = {
        people: [], with_accounts: true, can_wa: false, owner_reachable: true, own_id: "u1", can_claim: false,
        counts: { all: 0, account: 0, roster: 0 }, can_edit: true, can_sync: false, roles: ["owner", "admin", "member", "viewer"],
        total: 0, page: 1, limit: 20, facets: { roles: {}, channels: { linked: 0, unlinked: 0 }, sections: {} },
      }
      if (url.pathname === "/api/me") return route.fulfill({ json: ME })
      if (url.pathname === "/api/people/invite") { invited.push(url.pathname); return route.fulfill({ status: 500, json: {} }) }
      if (url.pathname !== "/api/people") return route.fulfill({ status: 404, json: { detail: "Not found" } })
      // The whole roster, asked for by 发送邀请: held until the card is folded.
      if (!url.search) { const held = new Promise<void>((done) => { answer = done }); resolve(); await held }
      return route.fulfill({ json: people })
    })
  })
  await page.addInitScript(() => localStorage.setItem("hl-lang", "en"))
  await page.goto(`${LIVE_URL}/people`)
  await page.getByRole("button", { name: /^Invite/ }).first().click()
  await page.getByPlaceholder("jane@example.com").fill("new@example.com")
  await page.getByRole("button", { name: /^Send/ }).click()
  await asked
  await page.getByRole("button", { name: "Cancel" }).click()
  const answered = page.waitForResponse((r) => r.url().endsWith("/api/people"))
  answer()
  await answered
  await page.waitForTimeout(300)
  expect(invited).toEqual([])
})

test("the plugins list searches core's directory as it is typed, and keeps what needs someone in sight", async ({ page }) => {
  const asked: string[] = []
  const server = (id: string, more = {}) => ({ resource_id: id, title: id, source: "curated", status: "ready", detail: "", revision: "1", connected: true, ...more })
  const entry = (id: string) => ({ resource_id: id, kind: "mcp", name: id, title: id, summary: "", source: "curated", publisher: "", homepage: "", logo: "", logo_alt: "", tags: [], status: "not_installed" })
  await page.route(/\/(api|auth)\//, (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === "/api/me") return route.fulfill({ json: { ...ME, nav: [{ group: "all", items: [{ id: "mcps", href: "/mcps" }] }] } })
    if (url.pathname === "/api/resources") return route.fulfill({ json: { resources: [
      ...Array.from({ length: 9 }, (_, i) => server(`alpha-${i}`)), server("zulu", { status: "pending_auth", connected: false }), server("github", { managed_by: "github" }),
    ] } })
    if (url.pathname === "/api/resources/catalog") {
      const q = url.searchParams.get("q")
      if (q) asked.push(q)
      return route.fulfill({ json: { entries: q === "hidden" ? [entry("hidden-server")] : [], next_cursor: "", errors: [] } })
    }
    return route.fulfill({ status: 404, json: { detail: "Not found" } })
  })
  await page.addInitScript(() => localStorage.setItem("hl-lang", "en"))
  await page.goto(`${LIVE_URL}/plugins?tab=mcps&sort=name`)
  await expect(page.locator("[data-row-open]").first()).toHaveText("zulu")
  await page.getByRole("button", { name: "Show all 11" }).click()
  // This person has no plugins page, so the server GitHub's plugin runs keeps its own row.
  await expect(page.getByRole("button", { name: "github", exact: true })).toBeVisible()
  await page.keyboard.press("/")
  await page.keyboard.type("hidden")
  await expect(page.getByRole("button", { name: "hidden-server", exact: true })).toBeVisible()
  expect(asked).toEqual(["hidden"])
})
