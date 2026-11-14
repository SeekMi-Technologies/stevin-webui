// The activity ledger as core serves it (console/api.py: /api/tasks/page, /api/tasks/{id},
// POST /api/tasks, POST /api/tasks/{id}/{approve|reject}; /api/onboarding), and the one
// mapping from core's rows onto the page's Task shape.
import type { Task, TaskStatus } from "@/data"
import { lang, tr } from "@/i18n"

export type TaskFilter = "all" | "routine" | "review" | "failed" | "done"
type CoreStatus = "queued" | "in_progress" | "ready_for_review" | "done" | "failed" | "cancelled"

export type CoreTaskRow = {
  id: string
  title: string
  status: CoreStatus
  origin: string
  automation_id: string | null
  model: string
  model_display_name: string
  created: string
  finished: string | null
}

export type TaskPage = {
  tasks: CoreTaskRow[]
  counts: Record<TaskFilter, number>
  anchor: string | null
  next_cursor: string | null
  has_newer: boolean
}

export type PendingCall = { tool: string; arguments?: string; display?: string; target?: string }

export type CoreTaskDetail = CoreTaskRow & {
  goal: string
  created_by: string
  can_approve: boolean
  can_reject: boolean
  result: { reply?: string }
  pending: { calls?: PendingCall[] }
  error: string | null
  started: string
  remember_label?: string
}

export type OnboardingStep = { key: string; done: boolean; href: string }
export type Decision = { detail: string; warning?: string }

const STATUS: Record<CoreStatus, TaskStatus> = {
  queued: "queued",
  in_progress: "running",
  ready_for_review: "review",
  done: "done",
  failed: "failed",
  cancelled: "cancelled",
}

export const ORIGIN_LABEL: Record<string, string> = {
  agent: tr("聊天"),
  ui: tr("控制台"),
  automation: tr("自动化|来源"),
}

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

const locale = () => (lang === "en" ? "en-US" : "zh-CN")

function when(value: string | null | undefined): { day: string; time: string } {
  const date = stamp(value)
  if (!date) return { day: "—", time: "" }
  const time = date.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit", hour12: false })
  const today = new Date()
  const sameDay = date.toDateString() === today.toDateString()
  return { day: sameDay ? tr("今天") : date.toLocaleDateString(locale(), { month: "short", day: "numeric" }), time }
}

function took(started: string | null | undefined, finished: string | null | undefined): string {
  const from = stamp(started), to = stamp(finished)
  if (!from || !to) return "—"
  const s = Math.max(0, (to.getTime() - from.getTime()) / 1000)
  if (s < 60) return `${Math.round(s)}s`
  if (s < 3600) return `${Math.round(s / 60)}m`
  return `${(s / 3600).toFixed(1)}h`
}

// What an approval would let run, as the chat card says it: core's own description when it has
// one (an install names its exact versions), else the tool and its arguments.
export function pendingText(calls: PendingCall[] = []): string {
  return calls.map((call) => {
    if (call.display) return `${call.tool}${call.target ? ` — ${call.target}` : ""}\n${call.display}`
    let args = call.arguments ?? ""
    try {
      const parsed = JSON.parse(args)
      args = parsed && Array.isArray(parsed.args) ? `lark-cli ${parsed.args.join(" ")}` : JSON.stringify(parsed, null, 1)
    } catch { /* not JSON: show as given */ }
    return `${call.tool}\n${args}`
  }).join("\n\n")
}

export function toTask(row: CoreTaskRow | CoreTaskDetail): Task {
  const detail = "goal" in row ? row : null
  const status = STATUS[row.status] ?? "queued"
  const at = when(row.created)
  const calls = detail?.pending?.calls ?? []
  return {
    id: row.id,
    title: row.title,
    status,
    requester: "",
    source: ORIGIN_LABEL[row.origin] ?? row.origin,
    day: at.day,
    time: at.time,
    duration: took(detail?.started, row.finished),
    model: row.model_display_name || row.model,
    goal: detail?.goal ?? "",
    steps: [],
    approval: status === "review" && calls.length ? pendingText(calls) : undefined,
    result: detail?.result?.reply || undefined,
    error: detail?.error || undefined,
    automation: row.automation_id || undefined,
    canApprove: detail?.can_approve,
    canReject: detail?.can_reject,
    rememberLabel: detail?.remember_label || undefined,
  }
}

// The setup checklist's steps, keyed as core names them.
export const STEP_LABEL: Record<string, string> = {
  channel: tr("连接飞书或 Lark"),
  grant: tr("批准权限"),
  roster: tr("同步通讯录"),
  identity: tr("关联你的聊天账号"),
  password: tr("设置登录密码"),
}
