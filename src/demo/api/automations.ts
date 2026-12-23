import { ApiError } from "@/lib/api"
import { tr } from "@/i18n"
import { buildRule, type AutomationDetail, type CoreAutomation, type CoreTrigger, type EventRow, type Events, type ModelAccess } from "@/lib/automations"
import { automations, tasks, type Automation } from "../data"
import { at, notFound, type Handler } from "./http"
import { installedMcps } from "./mcps"

const ZONE = "Asia/Shanghai"
const WINDOW = 30
const MODELS: ModelAccess = {
  can_choose_model: true,
  automation_models: [{ id: "gpt-5.1", display_name: "GPT-5.1" }, { id: "gpt-5.1-mini", display_name: "GPT-5.1 Mini" }],
  automation_default_model: "gpt-5.1", automation_default_model_display_name: "GPT-5.1", automation_default_model_available: true,
}

const triggerOf = (t: Pick<Automation, "trigger" | "rule" | "when">): CoreTrigger =>
  t.trigger === "schedule" ? { type: "schedule", rrule: buildRule(t.when!, ZONE) }
    : t.trigger === "github" ? { type: "github", repo: "kuei/webapp", event: "issues", action: "opened" }
    : t.trigger === "base" ? { type: "feishu_base", base: "https://kuei.feishu.cn/base/demo", table: t.rule, watched_field: tr("状态") }
    : { type: "custom" }

type Kept = Omit<CoreAutomation, "spark"> & { secret: string }
const models = (override: string | null) => ({
  model: override ?? MODELS.automation_default_model, model_override: override, model_uses_default: !override, model_available: true,
  model_display_name: MODELS.automation_models.find((m) => m.id === override)?.display_name ?? MODELS.automation_default_model_display_name,
})
const secret = () => `whsec_demo_${Math.random().toString(36).slice(2, 14)}`
const webhook = (id: string, triggers: CoreTrigger[]) => triggers.some((t) => t.type === "custom") ? { address: `https://kuei.example.com/webhook/automations/${id}` } : {}

const kept: Kept[] = automations.map((a) => {
  const triggers = [a, ...(a.more ?? [])].map(triggerOf)
  return {
    id: String(a.id), title: a.name, goal: a.goal, triggers, describe: [], recurrence: "", webhook_filter: "", rate_limit: a.limit ?? "{}",
    mcp_scope: a.tools ? a.tools.filter((t) => t.startsWith("mcp:")).map((t) => t.slice(4)) : null,
    last_run_at: a.last ? at(...a.last) : "", missed_at: "", stalled: !a.enabled, created: at(60 + a.id), secret: secret(),
    ...models(null), ...webhook(String(a.id), triggers),
  }
})

// What each has done over the window. Runs the demo's tasks list knows link to their task; the
// rest are worked out from the automation, so the same page shows the same numbers every time.
const history = new Map<string, EventRow[]>(automations.map((a) => {
  if (!a.last) return [String(a.id), []]
  const [since, time] = a.last
  const rows: EventRow[] = tasks.filter((t) => t.automation === a.id).map((t) => ({
    at: at(since, t.time), outcome: t.status === "failed" ? "failed" : "delivered", what: t.title, n: 1, seconds: 240, credits: 12, billable: true, task_id: String(t.id), retryable: t.status === "failed",
  }))
  const every = a.when?.freq === "weekly" ? 7 : a.when?.freq === "monthly" ? 30 : 1
  for (let day = since + (rows.length ? every : 0); day < WINDOW; day += every) {
    const weekday = new Date(at(day)).getDay()
    if (a.when?.freq === "weekdays" && (weekday === 0 || weekday === 6)) continue
    const runs = a.when ? 1 : 1 + (day * 7 + a.id) % 3
    for (let i = 0; i < runs; i++) {
      const outcome = (day * 5 + a.id + i) % 23 === 0 ? "failed" : (day * 3 + a.id + i) % 29 === 0 ? "skipped" : "delivered"
      rows.push({ at: at(day, i ? `${String(9 + i * 3).padStart(2, "0")}:${time.slice(3)}` : time), outcome, what: a.name, n: 1, seconds: outcome === "skipped" ? null : 60 + (day * 37 + a.id) % 240, credits: outcome === "skipped" ? null : 6, billable: outcome !== "skipped", task_id: "", retryable: false })
    }
  }
  return [String(a.id), rows]
}))
const rowsOf = (id: string) => history.get(id) ?? []
const dayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
function dailyOf(id: string) {
  const days = Array.from({ length: WINDOW }, (_, i) => ({ day: dayKey(new Date(Date.now() - (WINDOW - 1 - i) * 86_400_000)), succeeded: 0, failed: 0, skipped: 0, rejected: 0 }))
  const byDay = new Map(days.map((d) => [d.day, d]))
  for (const r of rowsOf(id)) {
    const day = byDay.get(dayKey(new Date(r.at)))
    if (day) day[r.outcome === "failed" ? "failed" : r.outcome === "skipped" ? "skipped" : "succeeded"] += r.n
  }
  return days
}
function eventsOf(id: string): Events {
  const rows = rowsOf(id)
  const ran = rows.filter((r) => r.outcome !== "skipped")
  const succeeded = ran.filter((r) => r.outcome !== "failed").length
  return { window_days: WINDOW, rows, daily: dailyOf(id), stats: { fires: ran.length, succeeded, success_rate: ran.length ? Math.round(succeeded / ran.length * 1000) / 10 : null } }
}

const detailOf = ({ ...a }: Kept): AutomationDetail => ({
  ...a, ...MODELS, can_write: true, spark: dailyOf(a.id),
  mcp_scope_resources: (a.mcp_scope ?? []).map((id) => {
    const m = installedMcps().find((x) => x.resource_id === id)
    return { resource_id: id, title: m?.title ?? id, status: m?.status ?? "not_installed", logo: "" }
  }),
})
const listed = (a: Kept): CoreAutomation => {
  const { secret: _secret, ...rest } = a
  void _secret
  return { ...rest, spark: dailyOf(a.id) }
}

function written(id: string, body: Record<string, unknown>) {
  const triggers = body.triggers as CoreTrigger[]
  return {
    title: String(body.title), goal: String(body.instructions), triggers, mcp_scope: (body.mcp_scope ?? null) as string[] | null,
    webhook_filter: String(body.webhook_filter ?? ""), rate_limit: body.max_runs_per_hour ? JSON.stringify({ max_runs: body.max_runs_per_hour, window_minutes: 60 }) : "{}",
    ...models((body.model ?? null) as string | null), address: undefined, ...webhook(id, triggers),
  }
}

let nextId = Math.max(...automations.map((a) => a.id)) + 1

export const automationsApi: Handler = (method, [area, id, verb, , last], _query, body) => {
  if (area !== "automations") return undefined
  if (!id) {
    if (method === "GET") return { automations: kept.map(listed), ...MODELS }
    const created = String(nextId++)
    kept.unshift({ id: created, describe: [], recurrence: "", last_run_at: "", missed_at: "", stalled: false, created: new Date().toISOString(), secret: secret(), ...written(created, body) })
    return { id: created }
  }
  if (id === "mcp-options") return { resources: installedMcps().map((m) => ({ resource_id: m.resource_id, title: m.title, source: m.source, status: m.status, logo: "" })) }
  if (id === "github-repos") return { repos: ["kuei/webapp", "kuei/console", "kuei/docs"] }
  if (id === "validate-schedule") {
    if (!/FREQ=(HOURLY|DAILY|WEEKLY|MONTHLY)/.test(String(body.rrule))) throw new ApiError(400, "Invalid schedule")
    return { valid: true }
  }
  const a = kept.find((x) => x.id === id) ?? notFound()
  if (method === "PATCH") { Object.assign(a, written(id, body)); return { id } }
  if (verb === "events") return eventsOf(id)
  if (verb === "rotate-key") { a.secret = secret(); return { secret: a.secret } }
  if (verb === "cancel") { kept.splice(kept.indexOf(a), 1); return {} }
  if (verb === "run" || (verb === "runs" && last === "retry")) {
    a.last_run_at = new Date().toISOString()
    history.set(id, [{ at: a.last_run_at, outcome: "delivered", what: a.title, n: 1, seconds: 42, credits: 6, billable: true, task_id: "", retryable: false }, ...rowsOf(id)])
    return {}
  }
  return detailOf(a)
}
