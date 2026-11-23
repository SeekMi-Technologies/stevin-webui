// GET /api/integrations[/{provider}] (core console/api.py _provider_status) and the shapes the
// integration page reads from it. Writes: POST /api/{p}/connect|disconnect|publish|sso,
// POST /api/{p}/permissions/probe, GET /api/{p}/repos, PUT /api/{p}/default-repo.
export type ConnectSession = { provider: string; state: "starting" | "pending" | "committing" | "done" | "error" | string; url: string | null; detail: string | null }
export type FeatureRow = { key: string; title: string; enables: string; scopes: string[]; missing: string[]; state: string; detail: string; grant_url: string | null }
export type GrantLink = { url: string; titles: string[]; count: number }
export type PublishState = "unpublished" | "review_pending" | "unverified" | "failed" | "live"
export type SsoState = "setup" | "pending" | "manual" | "ready"

export type Provider = {
  id: string
  title: string
  logo: string | null
  description: string
  kind: "channel" | "toolkit" | string
  connectable: boolean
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

// core static/app.js providerState: an errored attempt first, then connected (a channel only
// once its bot runs), then an attempt in flight, else not connected.
export function stateOf(p: Provider, label: (zh: string) => string): { tone: Tone; label: string } {
  const s = p.session
  if (s?.state === "error") return { tone: "bad", label: label("需要处理") }
  if (p.connected && (p.kind !== "channel" || p.running)) return { tone: "ok", label: label(p.kind === "channel" ? "已连接 · 在线" : "已连接") }
  if (p.connected) return { tone: "running", label: label("已连接 · 启动中") }
  if (s && (s.state === "starting" || s.state === "pending" || s.state === "committing")) return { tone: "running", label: label("连接中…") }
  return { tone: "idle", label: label("未连接") }
}
