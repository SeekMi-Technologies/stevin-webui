// Core's MCP surface (console/routers/resources.py): installed servers (GET /api/resources),
// the directory (GET /api/resources/catalog), one installation (GET /api/resources/{id}), and
// install / register / connect / test / review tools / enable / disable / uninstall.
import { tr } from "@/i18n"
import type { Tone } from "@/lib/integrations"

export type McpStatus = "not_installed" | "pending_auth" | "connecting" | "validating" | "ready" | "disabled" | "invalid" | "failed"

export type InstalledMcp = { resource_id: string; title: string; source: string; managed_by?: string; status: McpStatus; detail: string; revision: string; connected: boolean }
export type CatalogEntry = { resource_id: string; kind: string; name: string; title: string; summary: string; source: string; publisher: string; homepage: string; logo: string; logo_alt: string; tags: string[]; status: McpStatus }
export type CatalogPage = { entries: CatalogEntry[]; next_cursor: string; errors: { source: string; detail: string }[] }

export function mcpNameFromUrl(value: string): string {
  try {
    const host = new URL(value.trim()).hostname.toLowerCase().replace(/^(?:mcp|www|api)\./, "")
    return host.split(".")[0].replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24).replace(/-+$/g, "")
  } catch {
    return ""
  }
}

export type AuthField = { name: string; label: string; description: string; required: boolean; secret: boolean; stage: "account" | "config" | "header" | string }
export type McpTool = { name: string; label: string; description?: string; access: string; confirm: string; reviewed: boolean; selected?: boolean; changed?: boolean }

export function normalizeMcpName(value: string): string {
  return value.trim().toLowerCase()
}

export const VALID_MCP_NAME = /^[a-z0-9][a-z0-9-]{0,23}$/

export function managedToolSelection(tools: McpTool[], next: Set<string>, dropped: string[] = []): string[] {
  return [...new Set([...next, ...tools.filter((t) => t.changed && t.selected && !dropped.includes(t.name)).map((t) => t.name)])]
}

export function managedMcpLabel(owner: string): string {
  return owner === "github" ? tr("由 GitHub App 管理") : tr("由 {0} 管理", [owner])
}

export function managedMcpPlugin(owner: string | null | undefined): { route: string; label: string } | null {
  return owner ? {
    route: `integrations/${encodeURIComponent(owner)}`,
    label: owner === "github" ? tr("前往 GitHub 插件管理") : tr("前往插件管理"),
  } : null
}

export function managedMcpUrlConflict(status: number, detail: unknown): { message: string; route: string } | null {
  if (status !== 409 || !detail || typeof detail !== "object") return null
  const { code, message, managed_by } = detail as Record<string, unknown>
  if (code !== "managed_mcp_url" || typeof message !== "string" || !message.trim()
    || typeof managed_by !== "string" || !/^[a-zA-Z0-9_-]+$/.test(managed_by)) return null
  return { message, route: `integrations/${managed_by}` }
}

export type McpDetail = {
  resource_id: string
  installed: boolean
  title: string
  summary: string
  source: string
  managed_by?: string | null
  homepage: string
  logo: string
  logo_alt: string
  transport: string
  status: McpStatus
  detail: string
  tools: McpTool[]
  tool_groups: { access: string; tools: McpTool[] }[]
  recommended: string[]
  reviewed_count: number
  unreviewed: boolean
  needs_credential: boolean
  credential: string
  auth: { scheme: string; managed: boolean; guide_url: string; fields: AuthField[] } | null
  dcr: string
  headers: string[]
  connected: boolean
  claims: { origin: string; origin_id: string }[]
}
export type McpSession = { state: "starting" | "pending" | "connected" | "error" | string; url: string | null; detail: string | null }

export const SOURCE_LABEL: Record<string, string> = { curated: tr("托管"), custom: tr("自定义") }

export function mcpState(status: McpStatus, connected: boolean): { tone: Tone; label: string } {
  switch (status) {
    case "ready": return { tone: "ok", label: tr("已连接") }
    case "pending_auth": return { tone: "warn", label: tr("待授权") }
    case "connecting": case "validating": return { tone: "running", label: tr("连接中…") }
    case "disabled": return { tone: "idle", label: tr("已停用") }
    case "invalid": case "failed": return { tone: "bad", label: tr("连接失败") }
    case "not_installed": return { tone: "idle", label: tr("未安装") }
    default: return { tone: connected ? "ok" : "warn", label: connected ? tr("已连接") : tr("未连接") }
  }
}

// Core's status detail in a sentence, for the ones this page knows: the tools moved under an
// approved review, so core refuses them until someone reviews again.
export function mcpNote(detail: string | null | undefined): { title: string; text: string } | undefined {
  const drift = detail?.match(/^reviewed tools no longer match the server \(missing: (.*?); changed: (.*?)\)$/)
  if (!drift) return undefined
  const names = (v: string) => v === "none" ? [] : v.split(", ")
  const missing = names(drift[1]), changed = names(drift[2])
  const parts = [
    changed.length ? tr("{0} 个工具的参数有变化（{1}）", [changed.length, changed.join("、")]) : "",
    missing.length ? tr("{0} 个工具已不存在（{1}）", [missing.length, missing.join("、")]) : "",
  ].filter(Boolean)
  return { title: tr("工具有变化，需要重新审核"), text: tr("上次审核之后，服务方更新了工具：{0}。在重新审核之前，Stevin 不会使用这个 MCP。", [parts.join(tr("；"))]) }
}

// Core's access groups, in its order, as the review groups them.
export const ACCESS: Record<string, { label: string; hint: string }> = {
  "data:read": { label: tr("只读"), hint: tr("只读不写，Stevin 直接调用。") },
  "data:write": { label: tr("写入"), hint: tr("涉及数据写入，默认每次执行前均需审批。") },
  "data:delete": { label: tr("删除"), hint: tr("删除操作不可撤销，始终需要人工审批，无法设为自动放行。") },
}
