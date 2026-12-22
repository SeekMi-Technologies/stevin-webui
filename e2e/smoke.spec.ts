import { expect, test, type Page } from "@playwright/test"

const PAGES = [
  "new", "activity", "activity/1286", "live", "sessions", "people", "permissions", "audit",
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
