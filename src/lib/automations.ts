// Core's automations (console/routers/automations.py) and the one translation the page owns:
// a schedule's fields ⇄ the RRULE core stores ("DTSTART;TZID=<zone>:19700101T000000\nRRULE:…").
// The test for showing a stored rule as fields is ROUND TRIP EQUALITY, as core's own editor:
// a rule these fields cannot say exactly stays verbatim (edited as text), never approximated.
import { DAY_LABEL, scheduleText, type Freq, type Schedule } from "@/data"
import { tr } from "@/i18n"
import { dayOf } from "@/lib/time"

export type CoreTrigger =
  | { type: "schedule"; rrule: string }
  | { type: "github"; repo: string; event: string; action?: string; hook_id?: number }
  | { type: "custom" }
  | { type: "feishu_base"; base: string; table: string; watched_field: string; [k: string]: unknown }
  | { type: string; [k: string]: unknown }

export type CoreAutomation = {
  id: string
  title: string
  goal: string
  mcp_scope: string[] | null
  // Which of Stevin's own tools its runs keep: null is all the org has on. Absent on an older core.
  builtin_scope?: string[] | null
  triggers: CoreTrigger[]
  describe: string[]
  recurrence: string
  webhook_filter: string
  rate_limit: string
  last_run_at: string
  missed_at: string
  stalled: boolean
  created: string
  model: string
  model_override: string | null
  model_display_name: string
  model_available: boolean
  model_uses_default: boolean
  address?: string
  address_error?: string
  spark?: Record<string, string | number>[]
}

export type ModelAccess = {
  can_choose_model: boolean
  automation_models: { id: string; display_name: string }[]
  automation_default_model: string
  automation_default_model_display_name: string
  automation_default_model_available: boolean
}

export type AutomationDetail = CoreAutomation & ModelAccess & {
  mcp_scope_resources: { resource_id: string; title: string; status: string; logo: string }[]
  can_write: boolean
  secret?: string
}

export type EventRow = { at: string; outcome: "delivered" | "silent" | "failed" | "skipped" | "stopped" | "running" | "rejected" | string; what: string; n: number; seconds: number | null; credits: number | null; pricing_pending?: boolean; billable: boolean; task_id: string; retryable: boolean }
export type Events = { window_days: number; stats: { fires: number; succeeded?: number; success_rate: number | null }; daily: Record<string, string | number>[]; rows: EventRow[] }
export type BuiltinOption = { name: string; provider: string }
export type McpOption = { resource_id: string; title: string; source: string; status: string; logo: string }

const DAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"]
export const localZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC" } catch { return "UTC" } }
export const zoneOf = (rrule: string) => (rrule.match(/TZID=([^:;\s]+)/) || [])[1]

const RULE_DAY = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"]
const twoDigits = (n: number) => String(n).padStart(2, "0")

function ruleParts(body: string): Record<string, string> | null {
  const parts: Record<string, string> = {}
  for (const bit of body.split(";")) {
    const eq = bit.indexOf("=")
    if (eq <= 0) return null
    const key = bit.slice(0, eq).trim().toUpperCase()
    if (!key || parts[key] !== undefined) return null
    parts[key] = bit.slice(eq + 1).trim()
  }
  return parts
}

function oneNumber(value: string | undefined): number | null | undefined {
  if (value === undefined) return undefined
  return /^\d+$/.test(value) ? Number(value) : null
}

function dtstartFacts(rrule: string) {
  const line = rrule.split(/\r?\n/).find((l) => l.startsWith("DTSTART"))
  const m = line?.match(/:(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/)
  if (!m) return null
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  return {
    year: Number(m[1]),
    month: Number(m[2]),
    day: Number(m[3]),
    weekday: date.getUTCDay() === 0 ? 7 : date.getUTCDay(),
    hour: Number(m[4]),
    minute: Number(m[5]),
    second: Number(m[6]),
  }
}

// The list/detail sentence for any simple RRULE, unlike parseRule's exact round trip for
// the editor. Anything whose meaning this does not cover returns null, and the caller shows
// the stored rule rather than guessing.
export function recurrenceText(rrule: string): string | null {
  const lines = rrule.split(/\r?\n/)
  const ruleLines = lines.filter((l) => l.startsWith("RRULE:"))
  const body = ruleLines.length === 1 ? ruleLines[0].slice("RRULE:".length).trim() : rrule.trim()
  if (!body || body.includes("RRULE:")) return null
  const parts = ruleParts(body)
  if (!parts) return null
  const known = new Set(["FREQ", "INTERVAL", "COUNT", "BYSECOND", "BYMINUTE", "BYHOUR", "BYDAY", "BYMONTHDAY"])
  if (Object.keys(parts).some((k) => !known.has(k))) return null

  const freq = parts.FREQ
  const intervalPart = oneNumber(parts.INTERVAL)
  if (intervalPart === null) return null
  const interval = intervalPart ?? 1
  if (!freq || interval < 1) return null
  const dt = dtstartFacts(rrule)
  const hourPart = oneNumber(parts.BYHOUR)
  const minutePart = oneNumber(parts.BYMINUTE)
  const secondPart = oneNumber(parts.BYSECOND)
  if (hourPart === null || minutePart === null || secondPart === null) return null
  const hour = hourPart ?? dt?.hour ?? 0
  const minute = minutePart ?? dt?.minute ?? 0
  const second = secondPart ?? dt?.second ?? 0
  if (hour > 23 || minute > 59 || second !== 0) return null
  const time = `${twoDigits(hour)}:${twoDigits(minute)}`
  const schedule = { days: [1], date: 1, time }

  if (parts.COUNT !== undefined) {
    if (parts.COUNT !== "1" || freq !== "DAILY" || Object.keys(parts).length !== 2 || !dt) return null
    return tr("仅一次 · {0} {1}", [dayOf(new Date(dt.year, dt.month - 1, dt.day, hour, minute), false), time])
  }

  if (freq === "DAILY" && !parts.BYDAY && !parts.BYMONTHDAY) {
    return interval === 1 ? scheduleText({ ...schedule, freq: "daily" }) : tr("每 {0} 天 {1}", [interval, time])
  }

  if (freq === "WEEKLY" && !parts.BYMONTHDAY) {
    let days: number[]
    if (parts.BYDAY === undefined) {
      if (!dt) return null
      days = [dt.weekday]
    } else {
      const codes = parts.BYDAY.split(",").filter(Boolean)
      if (!codes.length || codes.some((d) => !RULE_DAY.includes(d))) return null
      days = codes.map((d) => RULE_DAY.indexOf(d) + 1)
    }
    days = [...new Set(days)].sort((a, b) => a - b)
    const isWeekdays = days.join(",") === "1,2,3,4,5"
    if (interval === 1) return scheduleText({ ...schedule, freq: isWeekdays ? "weekdays" : "weekly", days })
    return tr("每 {0} 周的{1} {2}", [interval, days.map((d) => DAY_LABEL[d - 1]).join(tr("、")), time])
  }

  if (freq === "MONTHLY" && !parts.BYDAY) {
    const values = parts.BYMONTHDAY === undefined ? [dt?.day ?? 1] : parts.BYMONTHDAY.split(",").map((v) => oneNumber(v))
    if (values.some((v) => v === null || v === undefined || v < 1 || v > 31)) return null
    const dates = [...new Set(values as number[])].sort((a, b) => a - b)
    const dateText = dates.map(String).join(tr("、"))
    if (interval === 1) return dates.length === 1 ? scheduleText({ ...schedule, freq: "monthly", date: dates[0] }) : tr("每月 {0} 日 {1}", [dateText, time])
    return tr("每 {0} 个月的 {1} 日 {2}", [interval, dateText, time])
  }

  if (freq === "HOURLY" && !parts.BYDAY && !parts.BYMONTHDAY && parts.BYHOUR === undefined) {
    if (interval === 1) return minute === 0 ? tr("每小时") : tr("每小时第 {0} 分", [minute])
    return minute === 0 ? tr("每 {0} 小时", [interval]) : tr("每 {0} 小时的第 {1} 分", [interval, minute])
  }

  return null
}

// GitHub's event ids as the person reads them. Unknown future events stay as core wrote them.
export function githubEventLabel(event: string): string {
  const labels: Record<string, string> = {
    workflow_run: tr("CI 运行结束"),
    pull_request: tr("有新的 PR"),
    push: tr("有新的提交"),
    issues: tr("有新的 Issue"),
    issue_comment: tr("有新的 Issue 评论"),
    release: tr("有新的发布"),
    pull_request_review: tr("有新的 PR 评审"),
    pull_request_review_comment: tr("有新的 PR 评审评论"),
    check_run: tr("检查运行结束"),
  }
  return labels[event] ?? event
}

export function buildRule(s: Schedule, tz: string): string {
  const [h, m] = s.time.split(":").map((x) => Number(x) || 0)
  const at = `;BYHOUR=${h};BYMINUTE=${m}`
  const rule = s.freq === "daily" ? `FREQ=DAILY${at}`
    : s.freq === "weekdays" ? `FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR${at}`
    : s.freq === "weekly" ? `FREQ=WEEKLY;BYDAY=${[...s.days].sort((a, b) => a - b).map((d) => DAYS[d - 1]).join(",")}${at}`
    : `FREQ=MONTHLY;BYMONTHDAY=${s.date || 1}${at}`
  return `DTSTART;TZID=${tz}:19700101T000000\nRRULE:${rule}`
}

// The fields a stored rule says, or null when they cannot say it exactly.
export function parseRule(rrule: string): Schedule | null {
  const tz = zoneOf(rrule)
  if (!tz) return null
  const body = rrule.split("RRULE:").pop()!.trim()
  const parts: Record<string, string> = {}
  for (const bit of body.split(";")) {
    const [k, v] = bit.split("=")
    if (!k || parts[k] !== undefined) return null
    parts[k] = v ?? ""
  }
  const time = `${String(Number(parts.BYHOUR) || 0).padStart(2, "0")}:${String(Number(parts.BYMINUTE) || 0).padStart(2, "0")}`
  const days = (parts.BYDAY ?? "").split(",").filter(Boolean).map((d) => DAYS.indexOf(d) + 1)
  let freq: Freq
  if (parts.FREQ === "DAILY") freq = "daily"
  else if (parts.FREQ === "MONTHLY") freq = "monthly"
  else if (parts.FREQ === "WEEKLY") freq = parts.BYDAY === "MO,TU,WE,TH,FR" ? "weekdays" : "weekly"
  else return null
  const s: Schedule = { freq, days: freq === "weekly" ? days : [1], date: Number(parts.BYMONTHDAY) || 1, time }
  return buildRule(s, tz) === rrule.trim().replace(/\r\n/g, "\n") ? s : null
}
