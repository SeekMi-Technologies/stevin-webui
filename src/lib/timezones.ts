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
