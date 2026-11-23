// Every moment the console shows is written here, one way, in the browser's time zone. Only
// today's carries the time of day; an older one is its day, and the minute is a hover away:
// 今天 14:05 · 昨天 · 10月23日 · 2025年10月17日 (Today 14:05 · Yesterday · Oct 23 · Oct 17, 2025).
import { lang, tr } from "@/i18n"

// Core writes timestamps as Postgres text ("2026-11-13 09:12:00+00" or ISO); a bare one is UTC.
export function stamp(value: string | null | undefined): Date | null {
  if (!value) return null
  let iso = value.trim().replace(" ", "T").replace(/(\.\d{3})\d+/, "$1")
  // Python/Postgres offsets come as +00, +0530 or +05:30; Date wants +HH:MM.
  iso = /[+-]\d\d$/.test(iso) ? iso + ":00" : iso.replace(/([+-]\d\d)(\d\d)$/, "$1:$2")
  if (!/([zZ]|[+-]\d\d:\d\d)$/.test(iso)) iso += "Z"
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? null : date
}

// The day alone: 10月23日, with the year once it is not this year's. `words` says 今天 / 昨天
// for those two days; a calendar date that has no time of day (a billing period) goes without.
export function dayOf(date: Date, words = true): string {
  const now = new Date()
  if (words) {
    const midnight = new Date(now); midnight.setHours(0, 0, 0, 0)
    const days = Math.round((midnight.getTime() - new Date(date).setHours(0, 0, 0, 0)) / 86400000)
    if (days === 0) return tr("今天")
    if (days === 1) return tr("昨天")
  }
  return date.toLocaleDateString(lang === "en" ? "en-US" : "zh-CN", { month: "short", day: "numeric", ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }) })
}

const clockOf = (date: Date) => `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`

export function dayTime(value: string | null | undefined): { day: string; time: string } | null {
  const date = stamp(value)
  return date && { day: dayOf(date), time: clockOf(date) }
}

// To the minute whatever the day (昨天 09:12 · 10月23日 16:00): what a hover shows, and what a
// record that is read for its exact time (the permissions log, a missed run) is written as.
export function whenExact(value: string | null | undefined, none = "—"): string {
  const at = dayTime(value)
  return at ? `${at.day} ${at.time}` : none
}

export function when(value: string | null | undefined, none = "—"): string {
  const date = stamp(value)
  if (!date) return none
  const today = new Date(date).setHours(0, 0, 0, 0) === new Date().setHours(0, 0, 0, 0)
  return today ? `${dayOf(date)} ${clockOf(date)}` : dayOf(date)
}

// The demo carries its times as written text (今天 14:05, 10月23日 16:00): the same rule for those.
export const brief = (text: string) => text.startsWith(tr("今天")) ? text : text.replace(/\s\d{1,2}:\d{2}$/, "")
