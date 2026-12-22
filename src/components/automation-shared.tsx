// What the automation pages share: core's addresses, trigger icons and the run counts.
import { CalendarClock, GitBranch, Table2, Webhook, Zap } from "lucide-react"
import { tr } from "@/i18n"
import { api, type Me } from "@/lib/api"
import { localZone, type AutomationDetail, type CoreTrigger, type Events } from "@/lib/automations"

export const path = (id: string) => `/api/automations/${encodeURIComponent(id)}`
export const automationQuery = (id: string) => ({ queryKey: ["automations", "one", id], queryFn: () => api<AutomationDetail>(path(id)) })
export const eventsQuery = (id: string) => ({ queryKey: ["automations", "events", id], queryFn: () => api<Events>(`${path(id)}/events`) })
export const KIND_ICON: Record<string, typeof Zap> = { schedule: CalendarClock, github: GitBranch, custom: Webhook, feishu_base: Table2 }
export const KIND_LABEL: Record<string, string> = { schedule: tr("按时间"), github: "GitHub", custom: "Webhook", feishu_base: tr("多维表格") }
export const kindOf = (a: { triggers: CoreTrigger[] }) => a.triggers[0]?.type ?? "custom"
export const count = (d: Record<string, string | number>, k: string) => Number(d[k]) || 0
// core's daily counts as the strip reads them; a delivery it turned away counts as skipped.
export const stripDays = (days?: Record<string, string | number>[]) => days?.map((d) => ({ key: String(d.day), ok: count(d, "succeeded"), failed: count(d, "failed"), skipped: count(d, "skipped") + count(d, "rejected") }))
export const eventDriven = (a: { triggers: CoreTrigger[] }) => a.triggers.some((t) => t.type !== "schedule")
// core stores the cap as {"max_runs": n, "window_minutes": 60}; "{}" is uncapped.
export const maxRuns = (raw?: string) => { try { return (JSON.parse(raw || "{}") as { max_runs?: number }).max_runs || undefined } catch { return undefined } }

// The tools an automation may narrow, in the person's words; a name this page does not know shows as itself.
export function builtinLabel(name: string) {
  return name === "search_web" ? tr("搜索网页") : name === "fetch_web" ? tr("读取网页") : name
}
// A new schedule runs on the zone core reads the person's clock in: their own, else the org's.
export const zoneFor = (me: Me) => me.user.timezone || me.org_timezone || me.default_timezone || localZone()
