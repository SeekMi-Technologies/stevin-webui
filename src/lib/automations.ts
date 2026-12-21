// Core's automations (console/routers/automations.py) and the one translation the page owns:
// a schedule's fields ⇄ the RRULE core stores ("DTSTART;TZID=<zone>:19700101T000000\nRRULE:…").
// The test for showing a stored rule as fields is ROUND TRIP EQUALITY, as core's own editor:
// a rule these fields cannot say exactly stays verbatim (edited as text), never approximated.
import type { DemoMcp, Freq, Integration, Schedule } from "@/data"

export function demoAutomationTools(
  integrations: readonly Pick<Integration, "id" | "name" | "status">[],
  installed: readonly Pick<DemoMcp, "id" | "name" | "connected">[],
  catalog: readonly Pick<DemoMcp, "id" | "name">[],
  selected: readonly string[],
) {
  const available = [
    ...integrations.filter((tool) => tool.status === "connected").map(({ id, name }) => ({ id, name, available: true })),
    ...installed.filter((mcp) => mcp.connected).map(({ id, name }) => ({ id: `mcp:${id}`, name, available: true })),
  ]
  const ids = new Set(available.map((tool) => tool.id))
  return [...available, ...selected.filter((id) => !ids.has(id)).map((id) => {
    const name = id.startsWith("mcp:")
      ? [...installed, ...catalog].find((mcp) => mcp.id === id.slice(4))?.name
      : integrations.find((tool) => tool.id === id)?.name
    return { id, name: name ?? id, available: false }
  })]
}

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

export function githubTriggerEvents(configured?: string[]): readonly string[] {
  return configured ?? ["push", "pull_request", "issues", "issue_comment", "release", "workflow_run"]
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
