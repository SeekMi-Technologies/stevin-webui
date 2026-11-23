// The timezone pickers in settings. Core stores IANA names (person.meta_json.timezone,
// org_pref.timezone) and answers null for "not chosen": PUT /api/account/timezone and
// PUT /api/account/org-timezone take {timezone: string | null}.
export const TIMEZONE_ENDPOINT = { personal: "/api/account/timezone", org: "/api/account/org-timezone" } as const

// The select's value for "not chosen" (core stores it as null).
export const DEFAULT_ZONE = "__default__"

const FALLBACK = ["America/Los_Angeles", "America/Denver", "America/Chicago", "America/New_York", "Europe/London", "Europe/Berlin", "Asia/Shanghai", "Asia/Hong_Kong", "Asia/Singapore", "Asia/Tokyo", "Australia/Sydney", "UTC"]

// Chrome's ICU still lists some zones only under their old names (Asia/Calcutta);
// add the current ones so a search for Kolkata finds it. Both are valid IANA names.
const CURRENT_NAMES = ["Asia/Kolkata", "Asia/Ho_Chi_Minh", "Asia/Kathmandu", "Asia/Yangon", "Europe/Kyiv", "America/Nuuk", "Atlantic/Faroe", "Pacific/Kanton"]

export function zoneNames(extra: (string | null | undefined)[] = []): string[] {
  let names: string[]
  try {
    names = (Intl as unknown as { supportedValuesOf: (key: string) => string[] }).supportedValuesOf("timeZone")
  } catch {
    names = FALLBACK
  }
  return [...new Set([...names, ...CURRENT_NAMES, "UTC", ...extra.filter((z): z is string => !!z)])].sort()
}

// "UTC+08:00" for a zone right now; "" when the browser can't say.
export function zoneOffset(zone: string, at = new Date()): string {
  try {
    const part = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longOffset" }).formatToParts(at).find((p) => p.type === "timeZoneName")?.value ?? ""
    return part === "GMT" ? "UTC+00:00" : part.replace("GMT", "UTC")
  } catch {
    return ""
  }
}

export const zoneLabel = (zone: string) => {
  const offset = zoneOffset(zone)
  return offset ? `${zone} · ${offset}` : zone
}
