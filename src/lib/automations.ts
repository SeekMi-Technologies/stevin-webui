// Core's automations (console/routers/automations.py) and the one translation the page owns:
// a schedule's fields ⇄ the RRULE core stores ("DTSTART;TZID=<zone>:19700101T000000\nRRULE:…").
// The test for showing a stored rule as fields is ROUND TRIP EQUALITY, as core's own editor:
// a rule these fields cannot say exactly stays verbatim (edited as text), never approximated.
import { untilDate, untilUtc, wallTimeIn, wallTimeToInstant } from "@/lib/timezones"

export type CoreTrigger =
  | { type: "schedule"; rrule: string }
  | { type: "github"; repo: string; event: string; action?: string; hook_id?: number }
  | { type: "custom" }
  | { type: "feishu_base"; base: string; table: string; watched_field: string; [k: string]: unknown }
  | { type: string; [k: string]: unknown }

export type RuleFreq = "once" | "hourly" | "daily" | "weekdays" | "weekly" | "monthly"
export type RuleEnd = { kind: "never" } | { kind: "count"; count: number } | { kind: "until"; date: string }
export type RulePlan = { freq: RuleFreq; every: number; days: number[]; date: number; time: string; day: string; end: RuleEnd; start: string }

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
const WEEKDAYS = "MO,TU,WE,TH,FR"
const RULE_KEYS = new Set(["FREQ", "INTERVAL", "BYDAY", "BYMONTHDAY", "BYHOUR", "BYMINUTE", "COUNT", "UNTIL"])
export const localZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC" } catch { return "UTC" } }
export const zoneOf = (rrule: string) => (rrule.match(/TZID=([^:;\s]+)/) || [])[1]

const two = (n: number) => String(n).padStart(2, "0")
const dayStamp = (day: string) => day.replace(/-/g, "")

export function buildRule(p: RulePlan, tz: string, now?: Date): string {
  if (p.freq !== "once" && p.freq !== "weekdays" && (!Number.isSafeInteger(p.every) || p.every < 1)) return ""
  const [rawHour, rawMinute] = p.time.split(":")
  const hour = Number(rawHour) || 0
  const minute = Number(rawMinute) || 0
  const interval = p.every > 1 ? `;INTERVAL=${p.every}` : ""
  const at = `;BYHOUR=${hour};BYMINUTE=${minute}`
  const rule = p.freq === "once" ? "FREQ=DAILY;COUNT=1"
    : p.freq === "hourly" ? `FREQ=HOURLY${interval};BYMINUTE=${minute}`
    : p.freq === "daily" ? `FREQ=DAILY${interval}${at}`
    : p.freq === "weekdays" ? `FREQ=WEEKLY;BYDAY=${WEEKDAYS}${at}`
    : p.freq === "weekly" ? `FREQ=WEEKLY${interval};BYDAY=${[...p.days].sort((a, b) => a - b).map((d) => DAYS[d - 1]).join(",")}${at}`
    : `FREQ=MONTHLY${interval};BYMONTHDAY=${p.date}${at}`
  const end = p.freq === "once" ? ""
    : p.end.kind === "count" ? `;COUNT=${p.end.count}`
    : p.end.kind === "until" ? `;UNTIL=${untilUtc(p.end.date, tz)}`
    : ""
  const stamp = p.freq === "once" ? `${dayStamp(p.day)}T${two(hour)}${two(minute)}00`
    : p.end.kind === "count" ? p.start || (now ? nextCountStart(p, tz, now) : "") : "19700101T000000"
  // A blank start marks a draft count limit. A stored DTSTART is kept on edits.
  if (now && !stamp) return ""
  return `DTSTART;TZID=${tz}:${stamp}\nRRULE:${rule}${end}`
}

// Adding COUNT moves DTSTART to the first remaining occurrence. For intervals,
// the candidate still has to belong to the same cycle as the recurring rule
// written by buildRule, whose start is 1970-01-01 in the rule's own time zone.
function nextCountStart(p: RulePlan, tz: string, now: Date): string {
  const hour = 3_600_000
  const day = 24 * hour
  const [h, m] = p.time.split(":").map(Number)
  const every = p.freq === "weekdays" ? 1 : p.every
  if (!Number.isInteger(every) || every < 1 || every > 99 ||
      !Number.isInteger(h) || h < 0 || h > 23 || !Number.isInteger(m) || m < 0 || m > 59) return ""
  const hourly = p.freq === "hourly"
  const unit = hourly ? hour : day
  // Start a day early so offsets near a transition can be compared as instants.
  const first = Math.floor((wallTimeIn(now, tz) - day) / unit)
  const stepLimit = hourly ? 24 + every + 2 : 2 + every * (p.freq === "monthly" ? 12 * 31 : 7)
  for (let slot = first; slot <= first + stepLimit; slot++) {
    const date = new Date(slot * unit)
    const weekday = (date.getUTCDay() + 6) % 7 + 1
    const week = Math.floor((slot + 3) / 7) // Monday of the week containing 1970-01-01.
    const month = (date.getUTCFullYear() - 1970) * 12 + date.getUTCMonth()
    const matches =
      p.freq === "weekdays" ? weekday <= 5
      : p.freq === "weekly" ? week % every === 0 && p.days.includes(weekday)
      : p.freq === "monthly" ? month % every === 0 && date.getUTCDate() === p.date
      : slot % every === 0
    if (!matches) continue
    const wall = slot * unit + (hourly ? 0 : h * hour) + m * 60_000
    if (wallTimeToInstant(wall, tz) > now.getTime()) {
      return new Date(wall).toISOString().slice(0, 19).replace(/[-:]/g, "")
    }
  }
  return ""
}

function numberValue(value: string | undefined, min: number, max = Number.MAX_SAFE_INTEGER): number | null {
  if (!value || !/^\d+$/.test(value)) return null
  const n = Number(value)
  return Number.isSafeInteger(n) && n >= min && n <= max ? n : null
}

function localStart(stamp: string): { day: string; time: string } | null {
  const match = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})$/.exec(stamp)
  if (!match) return null
  const [year, month, day, hour, minute, second] = match.slice(1).map(Number)
  const date = new Date(0)
  date.setUTCFullYear(year, month - 1, day)
  date.setUTCHours(hour, minute, second, 0)
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day ||
    hour > 23 || minute > 59 || second > 59) return null
  return { day: `${match[1]}-${match[2]}-${match[3]}`, time: `${two(hour)}:${two(minute)}` }
}

// Fields are shown only when they can rebuild the stored rule exactly.
export function parseRule(rrule: string): RulePlan | null {
  const normalized = rrule.trim().replace(/\r\n/g, "\n")
  const lines = normalized.split("\n")
  const startLine = /^DTSTART;TZID=([^:;\s]+):(\d{8}T\d{6})$/.exec(lines[0] ?? "")
  if (lines.length !== 2 || !startLine || !lines[1].startsWith("RRULE:")) return null
  const [, tz, stamp] = startLine
  const start = localStart(stamp)
  if (!start) return null
  const body = lines[1].slice(6)
  if (!body) return null
  const parts: Record<string, string> = {}
  for (const item of body.split(";")) {
    const match = /^([A-Z]+)=([^;=]+)$/.exec(item)
    if (!match || !RULE_KEYS.has(match[1]) || Object.hasOwn(parts, match[1])) return null
    parts[match[1]] = match[2]
  }
  const freq = parts.FREQ
  if (!freq || (parts.COUNT !== undefined && parts.UNTIL !== undefined)) return null

  const count = parts.COUNT === undefined ? null : numberValue(parts.COUNT, 1)
  if (parts.COUNT !== undefined && count === null) return null
  const keys = Object.keys(parts)
  if (freq === "DAILY" && count === 1 && keys.length === 2) {
    const plan: RulePlan = { freq: "once", every: 1, days: [1], date: 1, time: start.time, day: start.day, end: { kind: "never" }, start: "19700101T000000" }
    return buildRule(plan, tz) === normalized ? plan : null
  }

  const every = parts.INTERVAL === undefined ? 1 : numberValue(parts.INTERVAL, 1)
  if (every === null) return null
  let planFreq: RuleFreq
  if (freq === "HOURLY") planFreq = "hourly"
  else if (freq === "DAILY") planFreq = "daily"
  else if (freq === "WEEKLY") planFreq = parts.BYDAY === WEEKDAYS && parts.INTERVAL === undefined ? "weekdays" : "weekly"
  else if (freq === "MONTHLY") planFreq = "monthly"
  else return null

  const minute = numberValue(parts.BYMINUTE, 0, 59)
  if (minute === null) return null
  let time: string
  if (planFreq === "hourly") {
    time = `00:${two(minute)}`
  } else {
    const hour = numberValue(parts.BYHOUR, 0, 23)
    if (hour === null) return null
    time = `${two(hour)}:${two(minute)}`
  }
  const days = planFreq === "weekly"
    ? parts.BYDAY?.split(",").map((day) => DAYS.indexOf(day) + 1) ?? [1]
    : [1]
  if (days.some((day) => day < 1 || day > 7)) return null
  const date = planFreq === "monthly" ? numberValue(parts.BYMONTHDAY, 1, 31) : 1
  if (date === null) return null
  let end: RuleEnd = { kind: "never" }
  let countStart = "19700101T000000"
  if (count !== null) {
    end = { kind: "count", count }
    countStart = stamp
  } else if (parts.UNTIL !== undefined) {
    const until = untilDate(parts.UNTIL, tz)
    if (!until) return null
    end = { kind: "until", date: until }
  }
  const plan: RulePlan = { freq: planFreq, every, days, date, time, day: "", end, start: countStart }
  return buildRule(plan, tz) === normalized ? plan : null
}
