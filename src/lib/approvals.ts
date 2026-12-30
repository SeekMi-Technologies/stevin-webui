// Actions waiting for a decision here (core console/routers/sessions.py): GET /api/approvals lists
// those from automation runs and members' phone calls, a session's messages carry its own, and
// both are decided at POST /api/sessions/{id}/approvals/{id}/{approve|reject}.
import { api } from "@/lib/api"
import { tr } from "@/i18n"

export type PendingCall = { tool: string; arguments?: string; display?: string; target?: string }

export type PendingApproval = {
  approval_id: string
  session_id: string
  query: string
  calls: PendingCall[]
  remember_label: string
  escalated: boolean
  can_approve: boolean
  can_reject: boolean
  created: string
}

export type ListedApproval = PendingApproval & { title: string; automation_id: string | null; created_by: string | null }

export const approvalsQuery = {
  queryKey: ["approvals"] as const,
  queryFn: () => api<{ approvals: ListedApproval[] }>("/api/approvals"),
}

export const decideApproval = (approval: PendingApproval, approve: boolean, remember = false) =>
  api<{ detail: string; warning?: string }>(
    `/api/sessions/${encodeURIComponent(approval.session_id)}/approvals/${encodeURIComponent(approval.approval_id)}/${approve ? "approve" : "reject"}`,
    { method: "POST", body: remember ? { remember: true } : undefined },
  )

// The calls this page knows how to name, in a sentence; the exact text stays under it.
const MCP_TARGET = /^mcp:[^:]+:(.+)$/
export function pendingNote(calls: PendingCall[] = []): string | undefined {
  const notes = calls.map((call) => {
    const name = call.target?.match(MCP_TARGET)?.[1]
    if (call.tool === "connect_mcp" && name) return tr("Stevin 想连接 MCP「{0}」并使用它的工具。", [name])
    if (call.tool === "install_mcp" && name) return tr("Stevin 想安装 MCP「{0}」。", [name])
    return ""
  })
  return notes.length && notes.every(Boolean) ? notes.join("\n") : undefined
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
