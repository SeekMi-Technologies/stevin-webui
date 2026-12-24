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

test("a failed skills list request does not discard an open skill draft", async ({ page }) => {
  let failList!: () => void
  const pending = new Promise<void>((resolve) => { failList = resolve })
  await page.route(/\/api\//, async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === "/api/me") return route.fulfill({ json: ME })
    if (path === "/api/skills") await pending
    return route.fulfill({ status: 404, json: { detail: "Not found" } })
  })
  await page.addInitScript(() => localStorage.setItem("hl-lang", "en"))
  await page.goto(`${LIVE_URL}/skills/new`)
  const name = page.getByRole("dialog").getByLabel("Skill name")
  await name.fill("saved-draft")
  failList()
  await expect(page.getByText("Couldn’t load plugins")).toBeVisible()
  await expect(name).toHaveValue("saved-draft")
  await name.fill("still-editable")
  await expect(name).toHaveValue("still-editable")
})

test("a failed first search chunk does not replace the open page", async ({ page }) => {
  await page.route(/\/api\//, (route) => new URL(route.request().url()).pathname === "/api/me"
    ? route.fulfill({ json: ME }) : route.fulfill({ status: 404, json: {} }))
  const chunk = /\/assets\/command-menu-.*\.js$/
  await page.route(chunk, (route) => route.abort("internetdisconnected"))
  await page.addInitScript(() => localStorage.setItem("hl-lang", "en"))
  await page.goto(`${LIVE_URL}/activity`)
  await page.waitForLoadState("networkidle")
  await expect(page.getByText("Owner").first()).toBeAttached()
  await page.keyboard.press("Control+k")
  await expect(page.getByText("Search failed", { exact: true })).toBeVisible()
  await expect(page.getByText("Failed to load application")).toHaveCount(0)
  await expect(page.getByText("Owner").first()).toBeAttached()
  await page.unroute(chunk)
  await Promise.all([
    page.waitForNavigation(),
    page.getByText("Reload page", { exact: true }).click(),
  ])
  await page.waitForLoadState("networkidle")
  await expect(page.getByText("Owner").first()).toBeAttached()
  await page.keyboard.press("Control+k")
  await expect(page.getByRole("combobox")).toBeVisible()
})

test("Live-only users can open older call transcripts", async ({ page }) => {
  const calls = Array.from({ length: 5 }, (_, i) => ({
    call_sid: `call-${i + 1}`, first_words: `Call number ${i + 1}`,
    started_at: "2026-12-01T00:00:00Z", duration_s: 60, turns: 1, end_reason: "ended",
  }))
  await page.route(/\/api\//, (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === "/api/me") return route.fulfill({ json: { ...ME, nav: [{ group: "all", items: [{ id: "live", href: "/live" }] }] } })
    if (path === "/api/live/config") return route.fulfill({ json: { live_ready: true } })
    if (path === "/api/live/calls") return route.fulfill({ json: { calls } })
    if (path === "/api/live/calls/call-5") return route.fulfill({ json: {
      ...calls[4], items: [{ at: calls[4].started_at, who: "you", text: "Older transcript text" }],
    } })
    return route.fulfill({ status: 404, json: {} })
  })
  await page.addInitScript(() => localStorage.setItem("hl-lang", "en"))
  await page.goto(`${LIVE_URL}/live`)
  await expect(page.getByText("Call number 5", { exact: true })).toHaveCount(0)
  await page.getByRole("button", { name: "View all", exact: true }).click()
  await expect(page).toHaveURL(/\/live\?tab=history$/)
  await page.getByText("Call number 5", { exact: true }).click()
  await expect(page.getByText("Older transcript text", { exact: true })).toBeVisible()
})

test("Recent Activity opens the task list without Library access", async ({ page }) => {
  await page.route(/\/api\//, (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === "/api/me") return route.fulfill({ json: { ...ME, nav: [{ group: "all", items: [{ id: "activity", href: "/activity" }] }] } })
    if (path === "/api/tasks/page") return route.fulfill({ json: {
      tasks: [{ id: "1", title: "Task still visible", status: "done", origin: "ui", model: "test", created: "2026-12-01T00:00:00Z" }],
      anchor: "start", next_cursor: null, total: 1, has_newer: false, counts: { all: 1 },
    } })
    return route.fulfill({ status: 404, json: {} })
  })
  await page.addInitScript(() => localStorage.setItem("hl-lang", "en"))
  await page.goto(`${LIVE_URL}/new`)
  await page.getByRole("link", { name: "View all", exact: true }).click()
  await expect(page).toHaveURL(/\/activity$/)
  await expect(page.getByText("Task still visible", { exact: true })).toBeVisible()
  await expect(page.getByRole("tab", { name: "Artifacts" })).toHaveCount(0)
})

test("Activity fills the current short page before allowing Next", async ({ page }) => {
  const tasks = Array.from({ length: 262 }, (_, i) => ({
    id: String(i + 1),
    title: i < 250 ? "Routine check" : `Independent task ${i - 249}`,
    status: "done",
    origin: i < 250 ? "automation" : "ui",
    automation_id: i < 250 ? "a1" : null,
    model: "test",
    created: "2026-12-01T00:00:00Z",
    finished: null,
  }))
  await page.route(/\/api\//, (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === "/api/me") return route.fulfill({ json: ME })
    if (url.pathname !== "/api/tasks/page") return route.fulfill({ status: 404, json: {} })
    const start = Number(url.searchParams.get("cursor") ?? 0)
    return route.fulfill({ json: {
      tasks: tasks.slice(start, start + 50),
      anchor: "start", next_cursor: start + 50 < tasks.length ? String(start + 50) : null,
      total: tasks.length, has_newer: false, counts: { all: tasks.length },
    } })
  })
  await page.addInitScript(() => localStorage.setItem("hl-lang", "en"))
  await page.goto(`${LIVE_URL}/library`)
  await page.getByRole("tab", { name: "Activity", exact: true }).click()
  await page.getByRole("button", { name: "Load more tasks" }).click()
  await expect(page.getByText("Independent task 1", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Next", exact: true }).click()
  await expect(page.getByText("Independent task 12", { exact: true })).toBeVisible()
})

test("linked conversation follows new messages after loading the last forward page", async ({ page }) => {
  let latestId = 2
  const msg = (id: number) => ({
    id, role: "assistant", speaker: null, text: `Test message ${id}`, truncated: false,
    created: new Date().toISOString(),
  })
  await page.route(/\/api\//, (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === "/api/me") return route.fulfill({ json: ME })
    if (!url.pathname.endsWith("/messages")) return route.fulfill({ status: 404, json: {} })
    const around = url.searchParams.has("around_id")
    const after = url.searchParams.has("after_id")
    return route.fulfill({ json: {
      session_id: "dm:a", earlier_before_id: null,
      messages: around ? [msg(1)] : after ? [msg(2)] : Array.from({ length: latestId }, (_, i) => msg(i + 1)),
      later_after_id: around ? 1 : null, ...(around ? { around_found: true } : {}),
    } })
  })
  await page.addInitScript(() => localStorage.setItem("hl-lang", "en"))
  await page.goto(`${LIVE_URL}/sessions/dm:a?msg=1`)
  await page.getByRole("button", { name: "Load later messages" }).click()
  await expect(page.getByText("Test message 2")).toBeVisible()
  latestId = 3
  await expect(page.getByText("Test message 3")).toBeVisible({ timeout: 10_000 })
  await expect(page.getByText("Test message 1")).toBeVisible()
})

test("a linked conversation already at the end keeps following after a focus refetch", async ({ page }) => {
  let latestId = 1
  const msg = (id: number) => ({
    id, role: "assistant", speaker: null, text: `Focus message ${id}`, truncated: false,
    created: new Date().toISOString(),
  })
  await page.route(/\/api\//, (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === "/api/me") return route.fulfill({ json: ME })
    if (!url.pathname.endsWith("/messages")) return route.fulfill({ status: 404, json: {} })
    const around = url.searchParams.has("around_id")
    return route.fulfill({ json: {
      session_id: "dm:a", earlier_before_id: null,
      messages: around ? [msg(1)] : Array.from({ length: latestId }, (_, i) => msg(i + 1)),
      later_after_id: around && latestId > 1 ? 1 : null, ...(around ? { around_found: true } : {}),
    } })
  })
  await page.addInitScript(() => localStorage.setItem("hl-lang", "en"))
  await page.goto(`${LIVE_URL}/sessions/dm:a?msg=1`)
  await expect(page.getByText("Focus message 1")).toBeVisible()
  latestId = 2
  const refetch = page.waitForResponse((r) => r.url().includes("around_id="))
  await page.evaluate(() => {
    for (const visibilityState of ["hidden", "visible"]) {
      Object.defineProperty(document, "visibilityState", { configurable: true, value: visibilityState })
      window.dispatchEvent(new Event("visibilitychange"))
    }
  })
  await refetch
  await expect(page.getByRole("button", { name: "Load later messages" })).toHaveCount(0)
  latestId = 3
  await expect(page.getByText("Focus message 3")).toBeVisible({ timeout: 10_000 })
})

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
