// Core's MCP surface (console/routers/resources.py): installed servers (GET /api/resources),
// the directory (GET /api/resources/catalog), one installation (GET /api/resources/{id}), and
// install / register / connect / refresh tools / configure tools / enable / disable / uninstall.
import { tr } from "@/i18n"
import type { Tone } from "@/lib/integrations"

export type McpStatus = "not_installed" | "pending_auth" | "connecting" | "validating" | "ready" | "disabled" | "invalid" | "failed"

// Why core says a server does not answer; auth_expired is a sign-in the server used to accept.
export type McpHealth = { reason: { code: string } | null }
export const mcpExpired = (m: { state?: McpHealth }) => m.state?.reason?.code === "auth_expired"

export type InstalledMcp = { resource_id: string; title: string; source: string; managed_by?: string; status: McpStatus; detail: string; revision: string; connected: boolean; state?: McpHealth }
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
export type McpTool = { name: string; label: string; description?: string; access: string; confirm: string; enabled: boolean }
export type ConfirmationMode = "always" | "writes" | "deletes"

export function mcpConfirmationMode(value: unknown): ConfirmationMode {
  if (value === undefined) return "deletes"
  if (value === "writes" || value === "deletes") return value
  return "always"
}

export function normalizeMcpName(value: string): string {
  return value.trim().toLowerCase()
}

export const VALID_MCP_NAME = /^[a-z0-9][a-z0-9-]{0,23}$/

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
  state?: McpHealth
  detail: string
  refreshed_at: string | null
  tools: McpTool[]
  tool_groups: { access: string; tools: McpTool[] }[]
  enabled_count: number
  confirmation_mode: ConfirmationMode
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

export function mcpState(status: McpStatus, connected: boolean, expired = false): { tone: Tone; label: string } {
  if (expired && status !== "disabled") return { tone: "warn", label: tr("登录已过期") }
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

// Core's access groups in display order.
export const ACCESS: Record<string, { label: string; hint: string }> = {
  "data:read": { label: tr("只读"), hint: "" },
  "data:write": { label: tr("写入"), hint: tr("涉及数据写入，默认每次执行前均需审批。") },
  "data:delete": { label: tr("删除"), hint: tr("删除操作不可撤销，始终需要人工审批，无法设为自动放行。") },
}
