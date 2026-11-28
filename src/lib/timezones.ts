import { tr } from "@/i18n"

// The timezone pickers in settings. Core stores IANA names (person.meta_json.timezone,
// org_pref.timezone) and answers null for "not chosen": PUT /api/account/timezone and
// PUT /api/account/org-timezone take {timezone: string | null}.
export const TIMEZONE_ENDPOINT = { personal: "/api/account/timezone", org: "/api/account/org-timezone" } as const

// The select's value for "not chosen" (core stores it as null).
export const DEFAULT_ZONE = "__default__"

// The zones the console offers, named for people rather than by IANA id.
const COMMON_ZONES: [string, () => string][] = [
  ["America/Los_Angeles", () => tr("美西（洛杉矶）")],
  ["America/Denver", () => tr("美国山地（丹佛）")],
  ["America/Chicago", () => tr("美中（芝加哥）")],
  ["America/New_York", () => tr("美东（纽约）")],
  ["Europe/London", () => tr("伦敦")],
  ["Europe/Paris", () => tr("巴黎")],
  ["Europe/Berlin", () => tr("柏林")],
  ["Asia/Shanghai", () => tr("中国（上海）")],
  ["Asia/Hong_Kong", () => tr("香港")],
  ["Asia/Singapore", () => tr("新加坡")],
  ["Asia/Tokyo", () => tr("东京")],
]

// "UTC+08:00" for a zone right now; "" when the browser can't say.
export function zoneOffset(zone: string, at = new Date()): string {
  try {
    const part = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longOffset" }).formatToParts(at).find((p) => p.type === "timeZoneName")?.value ?? ""
    return part === "GMT" ? "UTC+00:00" : part.replace("GMT", "UTC")
  } catch {
    return ""
  }
}

const offsetMinutes = (offset: string) => {
  const m = /^UTC([+-])(\d{2}):(\d{2})$/.exec(offset)
  return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0
}

export const zoneName = (zone: string) => COMMON_ZONES.find(([z]) => z === zone)?.[1]() ?? zone

export const zoneLabel = (zone: string) => {
  const name = zoneName(zone)
  const offset = zoneOffset(zone)
  // UTC is its own offset: written once.
  return !offset ? name : offset.startsWith(name) ? offset : `${name} · ${offset}`
}

// The common zones by current UTC offset, plus a saved zone outside the list so it still shows.
export function zoneChoices(saved?: string | null): { value: string; label: string }[] {
  const zones = COMMON_ZONES.map(([z]) => z)
  if (saved && !zones.includes(saved)) zones.push(saved)
  return zones
    .map((zone, i) => ({ zone, i, at: offsetMinutes(zoneOffset(zone)) }))
    .sort((a, b) => a.at - b.at || a.i - b.i)
    .map(({ zone }) => ({ value: zone, label: zoneLabel(zone) }))
}

type ZonedParts = { year: number; month: number; day: number; hour: number; minute: number; second: number }

function partsAt(date: Date, tz: string): ZonedParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(date)
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return { year: Number(values.year), month: Number(values.month), day: Number(values.day), hour: Number(values.hour), minute: Number(values.minute), second: Number(values.second) }
}

const utcMs = (year: number, month: number, day: number, hour = 0, minute = 0, second = 0) => {
  const date = new Date(0)
  date.setUTCFullYear(year, month - 1, day)
  date.setUTCHours(hour, minute, second, 0)
  return date.getTime()
}
const two = (n: number) => String(n).padStart(2, "0")
const dateText = (p: Pick<ZonedParts, "year" | "month" | "day">) => `${String(p.year).padStart(4, "0")}-${two(p.month)}-${two(p.day)}`

export function todayIn(tz: string): string {
  return dateText(partsAt(new Date(), tz))
}

// Represent local calendar fields on the UTC time axis for calendar arithmetic.
export function wallTimeIn(date: Date, tz: string): number {
  const { year, month, day, hour, minute, second } = partsAt(date, tz)
  return utcMs(year, month, day, hour, minute, second)
}

export function nowIn(tz: string): string {
  const p = partsAt(new Date(), tz)
  return `${dateText(p)}T${two(p.hour)}:${two(p.minute)}`
}

function offsetAt(instant: number, tz: string): number {
  return wallTimeIn(new Date(instant), tz) - instant
}

export function wallTimeToInstant(wall: number, tz: string): number {
  const day = 86_400_000
  const offsets = [offsetAt(wall - day, tz), offsetAt(wall + day, tz)].sort((a, b) => b - a)
  const first = wall - offsets[0]
  if (offsets[0] === offsets[1] || wallTimeIn(new Date(first), tz) === wall) return first
  const second = wall - offsets[1]
  // Match core's dateutil interpretation: the first instant in a fold, the
  // post-transition offset for a wall time in a gap.
  return wallTimeIn(new Date(second), tz) === wall ? second : first
}

export function untilUtc(date: string, tz: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!match) return ""
  const [year, month, day] = match.slice(1).map(Number)
  const local = utcMs(year, month, day, 23, 59, 59)
  const check = new Date(local)
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return ""
  try {
    let instant = local - offsetAt(local, tz)
    instant = local - offsetAt(instant, tz)
    const p = new Date(instant)
    return `${String(p.getUTCFullYear()).padStart(4, "0")}${two(p.getUTCMonth() + 1)}${two(p.getUTCDate())}T${two(p.getUTCHours())}${two(p.getUTCMinutes())}${two(p.getUTCSeconds())}Z`
  } catch {
    return ""
  }
}

export function untilLocal(utcStamp: string, tz: string): string {
  const match = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(utcStamp)
  if (!match) return ""
  const [year, month, day, hour, minute, second] = match.slice(1).map(Number)
  const instant = utcMs(year, month, day, hour, minute, second)
  const check = new Date(instant)
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day ||
    hour > 23 || minute > 59 || second > 59) return ""
  try {
    const local = partsAt(check, tz)
    return `${dateText(local)}T${two(local.hour)}:${two(local.minute)}:${two(local.second)}`
  } catch {
    return ""
  }
}

export const untilDate = (utcStamp: string, tz: string) => untilLocal(utcStamp, tz).slice(0, 10)
