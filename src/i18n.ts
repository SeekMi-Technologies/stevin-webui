// The prototype's two languages. Every string in the console is written in Chinese and passed
// through tr(): in Chinese it comes back as is, in English it is looked up in en.ts (a string
// with {0}, {1}… takes the values after it, in the order the sentence needs them). The
// language is read once when the page loads and remembered in this browser; switching it
// reloads the page, so lists and labels built when a module loads are in the right language
// too. en.ts is loaded lazily only when lang === "en" so Chinese loads ship zero English strings.

export type Lang = "zh" | "en"
const KEY = "hl-lang"

function initialLanguage(): Lang {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === "zh" || saved === "en") return saved
  } catch {
    // Browser language still works when storage is unavailable.
  }

  for (const locale of [...(navigator.languages ?? []), navigator.language]) {
    const primary = locale?.toLowerCase().split("-")[0]
    if (primary === "zh" || primary === "en") return primary
  }
  return "en"
}

export const lang: Lang = initialLanguage()
document.documentElement.lang = lang === "en" ? "en" : "zh-CN"

let enDict: Record<string, string> = {}
let localePromise: Promise<void> | null = null

export function loadLocale(): Promise<void> {
  if (lang !== "en") return Promise.resolve()
  if (!localePromise) {
    localePromise = Promise.all([import("@/en"), import("@/demo/en")]).then(([own, demo]) => {
      enDict = { ...own.en, ...demo.en }
    })
  }
  return localePromise
}

export function setLang(next: Lang) {
  try { localStorage.setItem(KEY, next) } catch { /* private window */ }
  if (next !== lang) location.reload()
}

const missing = new Set<string>()

// Two more conventions: a key may carry a context after "|" when one Chinese word needs two
// English ones (成员 the page is People, 成员|角色 the role is Member); Chinese shows the part
// before it. And an English value may hold "singular||plural", picked by the first value.
export function tr(zh: string, args?: unknown[]): string {
  let s: string = zh.split("|")[0]
  if (lang === "en") {
    const hit = enDict[zh]
    if (hit === undefined) { if (!missing.has(zh)) { missing.add(zh); console.warn("[i18n] no English for", JSON.stringify(zh)) } }
    else s = hit.includes("||") ? hit.split("||")[args && Number(args[0]) === 1 ? 0 : 1] : hit
  }
  if (args) s = s.replace(/\{(\d+)\}/g, (_, i) => String(args[Number(i)] ?? ""))
  return s
}
