// The prototype's two languages. Every string in the console is written in Chinese and passed
// through t(): in Chinese it comes back as is, in English it is looked up in en.ts (a string
// with {0}, {1}… takes the values after it, in the order the sentence needs them). The
// language is read once when the page loads and remembered in this browser; switching it
// reloads the page, so lists and labels built when a module loads are in the right language
// too. (A product would use a real i18n library with keys and ICU plurals; this keeps the
// reference readable in Chinese.)
import { en } from "@/en"

export type Lang = "zh" | "en"
const KEY = "hl-lang"

// English unless this browser chose Chinese.
export const lang: Lang = (() => { try { return localStorage.getItem(KEY) === "zh" ? "zh" : "en" } catch { return "en" } })()
document.documentElement.lang = lang === "en" ? "en" : "zh-CN"

export function setLang(next: Lang) {
  if (next === lang) return
  try { localStorage.setItem(KEY, next) } catch { /* private window */ }
  location.reload()
}

const missing = new Set<string>()

// Two more conventions: a key may carry a context after "|" when one Chinese word needs two
// English ones (成员 the page is People, 成员|角色 the role is Member); Chinese shows the part
// before it. And an English value may hold "singular||plural", picked by the first value.
export function tr(zh: string, args?: unknown[]): string {
  let s: string = zh.split("|")[0]
  if (lang === "en") {
    const hit = en[zh]
    if (hit === undefined) { if (!missing.has(zh)) { missing.add(zh); console.warn("[i18n] no English for", JSON.stringify(zh)) } }
    else s = hit.includes("||") ? hit.split("||")[args && Number(args[0]) === 1 ? 0 : 1] : hit
  }
  if (args) s = s.replace(/\{(\d+)\}/g, (_, i) => String(args[Number(i)] ?? ""))
  return s
}
