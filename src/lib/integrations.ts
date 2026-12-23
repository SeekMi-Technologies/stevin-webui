import { tr } from "@/i18n"
import type { McpDetail } from "@/lib/mcps"

// GET /api/integrations[/{provider}] (core console/api.py _provider_status) and the shapes the
// integration page reads from it. Writes: POST /api/{p}/connect|disconnect|publish|sso,
// POST /api/{p}/permissions/probe, GET /api/{p}/repos, PUT /api/{p}/default-repo.
export type ConnectSession = { provider: string; state: "starting" | "pending" | "committing" | "done" | "error" | string; url: string | null; detail: string | null }
export type FeatureRow = { key: string; title: string; enables: string; scopes: string[]; missing: string[]; state: string; detail: string; grant_url: string | null }
export type GrantLink = { url: string; titles: string[]; count: number }
export type PublishState = "unpublished" | "review_pending" | "unverified" | "failed" | "live"
export type SsoState = "setup" | "pending" | "manual" | "ready"

export type AuthorizationFlow =
  | { type: "none" }
  | { type: "link"; providerId?: string }
  | { type: "form"; fields: string[] }

export function authorizationOf(flow: AuthorizationFlow, separator: string): { label: string; signInRequired: boolean } {
  if (flow.type === "none") return { label: tr("不需要"), signInRequired: false }
  if (flow.type === "form") return { label: tr("填写 {0}", [flow.fields.join(separator)]), signInRequired: true }
  return {
    label: flow.providerId === "slack" ? tr("所有者在 Slack 中授权") : tr("需要登录授权"),
    signInRequired: true,
  }
}

export type Provider = {
  id: string
  title: string
  logo: string | null
  description: string
  kind: "channel" | "toolkit" | string
  connectable: boolean
  private_connect?: boolean
  can_forget_installation?: boolean
  mcp?: (McpDetail & { enabled_count: number }) | null
  disconnectable?: boolean
  link_mode: "click" | "copy"
  has_tool_catalog: boolean
  // Stevin's own tools the org may keep a subset of (Stevin Tools); null for other plugins.
  tool_choice?: { slug: string; description: string; enabled: boolean }[] | null
  form: string[] | null
  form_defaults: Record<string, string> | null
  settings_form: string[] | null
  settings_values: Record<string, string>
  app_link_url: string | null
  owns_row: boolean
  blocked_by: string | null
  connected: boolean
  status: string
  running: boolean
  // The stored grant lacks scopes the app now asks for (Slack): an Owner must authorize again.
  reauthorize?: boolean
  info: Record<string, string>
  publish: { state: PublishState; version: string | null; error: string | null; console_url: string } | null
  sso: { state: SsoState; brand: "feishu" | "lark"; error: string | null; redirect_url: string; manual_redirect: boolean; grant_url: string | null; console_url: string } | null
  session: ConnectSession | null
  default_repo: { repo: string | null; source: string } | null
  permissions: FeatureRow[] | null
  grant_all_urls: GrantLink[]
}

export type Tone = "ok" | "info" | "warn" | "bad" | "idle" | "running"

export function usesAppInstall(p: Pick<Provider, "private_connect" | "kind" | "form" | "link_mode">): boolean {
  return p.private_connect === true && p.kind === "toolkit" && !p.form?.length && p.link_mode !== "copy"
}

export function installedAppLabel(info: Provider["info"]): string {
  if (!info.account) return tr("已连接")
  const account = tr("已连接：{0}", [info.account])
  const count = info.repo_count
  return count != null && /^\d+$/.test(String(count))
    ? tr("{0} · 已授权 {1} 个仓库", [account, String(count)])
    : account
}

export function canManageConnection(p: Pick<Provider, "id" | "private_connect">, can: (permission: string) => boolean, role: string): boolean {
  return can("integrations:write") && (p.private_connect === true
    ? can("integrations:install")
    : p.id !== "slack" || role === "owner")
}

export function connectRedirect(p: Pick<Provider, "id" | "private_connect">, session: ConnectSession): string | null {
  if (session.state !== "pending" || !session.url || !(p.private_connect === true || p.id === "slack")) return null
  try {
    const url = new URL(session.url)
    if (url.protocol !== "https:" || url.username || url.password) return null
    if (p.id === "slack" && (url.origin !== "https://slack.com" || url.pathname !== "/oauth/v2/authorize")) return null
    return url.href
  } catch {
    return null
  }
}

// Slack refused the stored installation: only authorizing again brings it back.
export const slackLostAccess = (p: Pick<Provider, "id" | "session">) =>
  p.id === "slack" && p.session?.state === "error" && !!p.session.detail?.startsWith("Slack no longer accepts this installation.")

// core static/app.js providerState: an errored attempt first, then connected (a channel only
// once its bot runs), then an attempt in flight, else not connected.
export function stateOf(p: Provider, label: (zh: string) => string): { tone: Tone; label: string } {
  const s = p.session
  if (slackLostAccess(p)) return { tone: "warn", label: label("登录已过期") }
  if (p.mcp?.state?.reason?.code === "auth_expired") return { tone: "warn", label: label("登录已过期") }
  if (s?.state === "error") return { tone: "bad", label: label("需要处理") }
  if (p.connected && (p.kind !== "channel" || p.running)) return { tone: "ok", label: label("已连接") }
  if (p.connected) return { tone: "running", label: label("连接中…") }
  if (s && (s.state === "starting" || s.state === "pending" || s.state === "committing")) return { tone: "running", label: label("连接中…") }
  return { tone: "idle", label: label("未连接") }
}
