import { expect, test, type Page } from "@playwright/test"

const PAGES = [
  "new", "activity", "live", "sessions", "people", "permissions", "audit",
  "automations", "automations?tab=runs", "automations/41", "automations/37", "automations/40/edit", "automations/new",
  "library", "library/1", "library/5",
  "integrations", "integrations/feishu", "integrations/github", "integrations/langfuse", "integrations/lark",
  "skills", "skills/team/meeting-notes", "skills/new",
  "mcps", "mcps/linear", "mcps/figma",
  "settings/account", "settings/usage", "settings/plans",
  "login", "no-such-page",
]
const SIZES = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } }

async function open(page: Page, path: string, lang: "en" | "zh") {
  const problems: string[] = []
  page.on("pageerror", (e) => problems.push(e.message))
  page.on("console", (m) => { if (m.type() === "error" || m.text().startsWith("[i18n]")) problems.push(m.text()) })
  page.on("request", (r) => { if (/^\/(api|auth)\//.test(new URL(r.url()).pathname)) problems.push(`asked core for ${r.url()}`) })
  await page.addInitScript((value) => localStorage.setItem("hl-lang", value), lang)
  await page.goto(`/${path}`)
  await expect(page.locator("#root")).not.toBeEmpty()
  // The demo answers after a beat: wait for the skeletons to go.
  await expect(page.locator("[aria-busy=true], [data-slot=skeleton]")).toHaveCount(0)
  return problems
}

for (const [size, viewport] of Object.entries(SIZES)) {
  test.describe(size, () => {
    test.use({ viewport })
    for (const path of PAGES) {
      test(`/${path}`, async ({ page }) => {
        const problems = await open(page, path, "en")
        const text = await page.locator("body").innerText()
        expect(text.trim().length).toBeGreaterThan(20)
        if (path !== "no-such-page") expect(text).not.toMatch(/couldn’t load|not found/i)
        expect(text.match(/[\u3400-\u9fff]+/g) ?? [], "Chinese left on an English page").toEqual([])
        const wide = await page.evaluate(() => [document.documentElement, ...document.querySelectorAll("main [data-slot=scroll-area-viewport]")]
          .filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => `${el.tagName} ${el.scrollWidth} > ${el.clientWidth}`))
        expect(wide, "scrolls sideways").toEqual([])
        expect(problems).toEqual([])
      })
    }
  })
}

test("Chinese shows without errors", async ({ page }) => {
  expect(await open(page, "automations/41", "zh")).toEqual([])
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("每日站会纪要")
})

test("the chart library loads for an automation's page, not for the list", async ({ page }) => {
  const scripts: string[] = []
  page.on("request", (r) => scripts.push(new URL(r.url()).pathname))
  const charts = () => scripts.filter((p) => /\/(runs-)?chart-/.test(p))
  await open(page, "automations", "en")
  await page.waitForLoadState("networkidle")
  expect(charts()).toEqual([])
  await page.getByText("Daily stand-up notes").first().click()
  await expect(page.locator("[data-slot=chart] svg").first()).toBeVisible()
  expect(charts()).not.toEqual([])
})

test("legacy Library searches open Artifacts, but new Recents searches stay in Recents", async ({ page }) => {
  await open(page, "library?q=retention", "en")
  await expect(page.getByRole("tab", { name: "Artifacts" })).toHaveAttribute("aria-selected", "true")
  await page.getByRole("button", { name: "Close search" }).click()
  await expect(page).toHaveURL(/\/library\?tab=artifacts$/)
  await expect(page.getByRole("tab", { name: "Artifacts" })).toHaveAttribute("aria-selected", "true")
  await page.goto("/library")
  await page.getByRole("textbox", { name: "Search", exact: true }).fill("retention")
  await expect(page).toHaveURL(/[?&]tab=recents&.*q=retention/)
  await page.reload()
  await expect(page.getByRole("tab", { name: "Recents" })).toHaveAttribute("aria-selected", "true")
})

test("an approval decided on Activity leaves the list", async ({ page }) => {
  const problems = await open(page, "activity", "en")
  const card = page.getByRole("region", { name: "Delete expired Q2 test events" })
  await card.getByRole("button", { name: "Decline", exact: true }).click()
  await expect(card).toHaveCount(0)
  expect(problems).toEqual([])
})

test("the Library's search filters Activity's runs and keeps the focus", async ({ page }) => {
  await open(page, "activity", "en")
  const search = page.getByRole("textbox", { name: "Search", exact: true })
  await search.click()
  await page.keyboard.type("stand-up")
  await expect(search).toHaveValue("stand-up")
  await expect(search).toBeFocused()
})

test("a demo file downloads from the list", async ({ page }) => {
  const problems = await open(page, "library", "en")
  await page.getByRole("tab", { name: "Artifacts" }).click()
  await page.getByRole("button", { name: /more actions/i }).nth(4).click()
  const file = page.waitForEvent("download")
  await page.getByRole("menuitem", { name: "Download" }).click()
  expect((await file).suggestedFilename()).toBe("retention_oct.py")
  expect(problems).toEqual([])
})

test("switching a demo skill back to an earlier version brings its files back", async ({ page }) => {
  await open(page, "skills/team/meeting-notes", "en")
  await page.getByRole("tab", { name: "File", exact: true }).click()
  await page.getByRole("radio", { name: "Edit" }).click()
  await page.getByRole("textbox", { name: "SKILL.md" }).fill("---\nname: meeting-notes\ndescription: changed\n---\nNEW TEXT")
  await page.getByRole("button", { name: "Save", exact: true }).click()
  await expect(page.getByRole("button", { name: "Save", exact: true })).toHaveCount(0)
  await page.getByRole("tab", { name: "Overview" }).click()
  await page.getByRole("button", { name: /this version/i }).first().click()
  await expect(page.getByText("changed", { exact: true })).toHaveCount(0)
  await page.getByRole("tab", { name: "File", exact: true }).click()
  await page.getByRole("radio", { name: "Edit" }).click()
  await expect(page.getByRole("textbox", { name: "SKILL.md" })).not.toHaveValue(/NEW TEXT/)
})

test("a disabled demo MCP cannot connect until enabled", async ({ page }) => {
  await open(page, "mcps/sentry", "en")
  const more = page.locator("[data-head-more]").first()
  const token = page.getByLabel("Token", { exact: true })
  await expect(token).toBeVisible()
  await more.click()
  await page.getByRole("menuitem", { name: "Disable" }).click()
  await expect(token).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Connect", exact: true })).toHaveCount(0)
  await more.click()
  await page.getByRole("menuitem", { name: "Enable" }).click()
  await expect(token).toBeVisible()
})

test("a demo skill offers recovery after its Feishu plugin is disconnected", async ({ page }) => {
  await open(page, "integrations/feishu", "en")
  const disconnect = async (provider: string) => {
    await page.locator("[data-head-more]").first().click()
    await page.getByRole("menuitem", { name: "Disconnect" }).click()
    await page.getByRole("alertdialog").getByRole("button", { name: "Disconnect" }).click()
    await expect(page.getByText(`Disconnected ${provider}`, { exact: true })).toBeVisible()
  }
  const navigate = (path: string) => page.evaluate((target) => {
    window.history.pushState(null, "", target)
    window.dispatchEvent(new PopStateEvent("popstate"))
  }, path)
  await disconnect("Feishu")
  await navigate("/skills/team/meeting-notes")
  await expect(page.getByText("Feishu disconnected", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Reconnect", exact: true }).click()
  await expect(page).toHaveURL((url) => url.pathname === "/plugins" && url.searchParams.get("details") === "feishu")

  await navigate("/integrations/lark")
  await page.locator("#f-app_id").fill("demo-app")
  await page.locator("#f-app_secret").fill("demo-value")
  await page.locator("form").getByRole("button", { name: "Connect", exact: true }).click()
  await expect(page.locator("[data-head-more]").first()).toBeVisible()
  await navigate("/skills/team/meeting-notes")
  await expect(page.getByText("Enabled", { exact: true }).first()).toBeVisible()

  await navigate("/integrations/lark")
  await disconnect("Lark")
  await navigate("/skills/team/meeting-notes")
  await expect(page.getByText("Lark disconnected", { exact: true })).toBeVisible()
})

test("a library item renames and deletes from the list", async ({ page }) => {
  const problems = await open(page, "library", "en")
  await page.getByRole("tab", { name: "Artifacts" }).click()
  const menu = (item: string) => page.getByRole("menuitem", { name: item })
  await page.getByRole("button", { name: /more actions/i }).first().click()
  await menu("Rename").click()
  await page.getByRole("dialog").getByRole("textbox").fill("Renamed in the demo")
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click()
  const renamed = page.locator("main").getByText(/^Renamed in the demo/)
  await expect(renamed).toBeVisible()
  await page.getByRole("button", { name: /more actions/i }).first().click()
  await menu("Delete").click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click()
  await expect(renamed).toHaveCount(0)
  expect(problems).toEqual([])
})

test("the search palette opens from the keyboard and finds a page", async ({ page }) => {
  const problems = await open(page, "activity", "en")
  await page.keyboard.press("Control+k")
  await page.getByRole("dialog").getByRole("combobox").fill("Library")
  await page.getByRole("dialog").getByRole("option", { name: "Library" }).first().click()
  await expect(page).toHaveURL(/\/library/)
  expect(problems).toEqual([])
})

test("search from the phone's drawer leaves the page it opens in reach", async ({ page }) => {
  await page.setViewportSize(SIZES.phone)
  const problems = await open(page, "activity", "en")
  await page.getByRole("button", { name: /sidebar/i }).first().click()
  await page.getByRole("button", { name: /^Search/ }).first().click()
  const input = page.getByRole("combobox")
  await input.fill("meeting-notes")
  await page.getByRole("option", { name: /meeting-notes/ }).first().click()
  await expect(page).toHaveURL(/team\/meeting-notes/)
  await expect(page.getByRole("dialog")).toHaveCount(0)
  expect(problems).toEqual([])
})

test("the plugins page groups by who can use it and returns to the tab a record was opened from", async ({ page }) => {
  const problems = await open(page, "plugins", "en")
  await expect(page.getByRole("heading", { name: "Connections" })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Skills", exact: true })).toBeVisible()
  await page.getByRole("tab", { name: "Yours" }).click()
  await expect(page.getByRole("heading", { name: "Connections" })).toHaveCount(0)
  await page.getByRole("button", { name: "Travel prep", exact: true }).click()
  await expect(page).toHaveURL(/details=person\/travel-brief/)
  // ↓ steps to the next of the three on that tab, and stops there.
  await page.getByRole("button", { name: "Next" }).click()
  await expect(page).toHaveURL(/details=person\/feedback-synthesis/)
  await expect(page.getByRole("button", { name: "Next" })).toBeDisabled()
  await page.getByRole("link", { name: "Skills" }).click()
  await expect(page.getByRole("tab", { name: "Yours" })).toHaveAttribute("aria-selected", "true")
  expect(problems).toEqual([])
})

test("connection details step between integrations and MCPs in list order", async ({ page }) => {
  await open(page, "plugins", "en")
  await page.getByRole("button", { name: "Langfuse", exact: true }).click()
  await page.getByRole("button", { name: "Next" }).click()
  await expect(page.getByRole("heading", { name: "Sentry", exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Previous" }).click()
  await expect(page.getByRole("heading", { name: "Langfuse", exact: true })).toBeVisible()
})

for (const direct of [false, true]) {
  test(`removing a personal skill returns to Yours (${direct ? "direct link" : "from list"})`, async ({ page }) => {
    if (direct) {
      await open(page, "plugins?view=available&q=no-such-plugin", "en")
      await page.getByRole("link", { name: "Library", exact: true }).click()
      await expect(page).toHaveURL(/\/library$/)
      await page.goto("/plugins?tab=skills&details=person/travel-brief")
    } else {
      await open(page, "plugins?view=mine&q=travel", "en")
      await page.getByRole("button", { name: "Travel prep", exact: true }).click()
    }
    await page.getByRole("button", { name: "More actions" }).click()
    await page.getByRole("menuitem", { name: "Remove", exact: true }).click()
    await page.getByRole("alertdialog").getByRole("button", { name: "Remove", exact: true }).click()
    await expect(page.getByRole("tab", { name: "Yours" })).toHaveAttribute("aria-selected", "true")
    if (direct) await expect(page).not.toHaveURL(/[?&]q=/)
    else await expect(page).toHaveURL(/[?&]q=travel/)
    await expect(page.getByRole("button", { name: "Travel prep", exact: true })).toHaveCount(0)
  })
}

test("browsing Available from Add MCP clears a failed search", async ({ page }) => {
  await open(page, "plugins?q=no-such-plugin", "en")
  await expect(page.getByText(/no plugins match/i)).toBeVisible()
  await page.getByRole("button", { name: "Add", exact: true }).click()
  await page.getByRole("menuitem", { name: "Add MCP" }).click()
  await page.getByRole("dialog").getByRole("button", { name: "Available", exact: true }).click()
  await expect(page.getByRole("tab", { name: "Available" })).toHaveAttribute("aria-selected", "true")
  await expect(page).not.toHaveURL(/[?&]q=/)
  await expect(page.getByRole("heading", { name: "Connections" })).toBeVisible()
})
