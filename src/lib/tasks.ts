// The activity ledger as core serves it (console/api.py: /api/tasks/page, /api/tasks/{id},
// POST /api/tasks, POST /api/tasks/{id}/{approve|reject}; /api/onboarding), and the one
// mapping from core's rows onto the page's Task shape.
import type { QueryClient } from "@tanstack/react-query"
import type { Task, TaskStatus } from "@/lib/domain-labels"
import { tr } from "@/i18n"
import { dayTime, stamp } from "@/lib/time"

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
  // Both are left out (null) of a later page asked for with counts=false.
  counts: Record<TaskFilter, number> | null
  // Rows matching the filter and the search, across every page.
  total?: number | null
  anchor: string | null
  next_cursor: string | null
  has_newer: boolean
}

export type PendingCall = { tool: string; arguments?: string; display?: string; target?: string; definition_confirmation?: boolean }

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

function took(started: string | null | undefined, finished: string | null | undefined): string {
  const from = stamp(started), to = stamp(finished)
  if (!from || !to) return "—"
  const s = Math.max(0, (to.getTime() - from.getTime()) / 1000)
  if (s < 60) return `${Math.round(s)}s`
  if (s < 3600) return `${Math.round(s / 60)}m`
  return `${(s / 3600).toFixed(1)}h`
}

// The same in a sentence, for the calls this page knows how to name; the exact text stays under it.
const MCP_TARGET = /^mcp:[^:]+:(.+)$/
export function pendingNote(calls: PendingCall[] = []): string | undefined {
  if (calls.some((call) => call.definition_confirmation)) {
    return tr("工具首次调用或定义更新后，会在对话或任务中要求确认。")
  }
  const notes = calls.map((call) => {
    const name = call.target?.match(MCP_TARGET)?.[1]
    if (call.tool === "connect_mcp" && name) return tr("Stevin 想连接 MCP「{0}」并使用它的工具。", [name])
    if (call.tool === "install_mcp" && name) return tr("Stevin 想安装 MCP「{0}」。", [name])
    return ""
  })
  return notes.length && notes.every(Boolean) ? notes.join("\n") : undefined
}

// Why a run failed, in a sentence, for the errors this page knows; core's own text stays under it.
export function errorNote(error: string | null | undefined): string | undefined {
  const turns = error?.match(/^MaxTurnsExceeded\b.*?\((\d+)\)/)
  if (turns) return tr("任务已达到 {0} 步执行上限仍未完成。建议拆分为更小的任务后重试。", [turns[1]])
  return undefined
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
  const at = dayTime(row.created)
  const calls = detail?.pending?.calls ?? []
  return {
    id: row.id,
    title: row.title,
    status,
    requester: "",
    source: ORIGIN_LABEL[row.origin] ?? row.origin,
    day: at?.day ?? "—",
    time: at?.time ?? "",
    duration: took(detail?.started, row.finished),
    model: row.model_display_name || row.model,
    goal: detail?.goal ?? "",
    steps: [],
    approval: status === "review" && calls.length ? pendingText(calls) : undefined,
    approvalNote: status === "review" ? pendingNote(calls) : undefined,
    result: detail?.result?.reply || undefined,
    error: detail?.error || undefined,
    errorNote: errorNote(detail?.error),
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

// After a task changed: every list reads again. Activity's later chunks are read only as a page
// asks for them, so invalidating would leave their old rows; they start over instead.
export async function refreshTasks(queries: QueryClient) {
  await queries.resetQueries({ predicate: ({ queryKey: key }) => key[0] === "tasks" && key[1] === "page" && key[5] === "after" })
  await queries.invalidateQueries({ queryKey: ["tasks"] })
}
