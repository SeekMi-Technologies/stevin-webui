// The console's one door to core. Same origin (Traefik sends /api and /auth to core), the
// session is core's httpOnly cookie, and errors come back FastAPI-style as {detail}.

import { tr } from "@/i18n"
import { demoApi } from "@/demo"
import { AuthApiError, isLiveAuth, restoreSession } from "@/lib/auth-api"

export class ApiError extends Error {
  status: number
  detail: unknown

  constructor(status: number, detail: unknown) {
    super(typeof detail === "string" ? detail : `HTTP ${status}`)
    this.name = "ApiError"
    this.status = status
    this.detail = detail
  }
}

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE"

// Where a lapsed session sends you: sign-in, then back to the page you were on.
export function loginUrl(): string {
  const here = window.location.pathname + window.location.search
  return here === "/" || here.startsWith("/login") ? "/login" : "/login?next=" + encodeURIComponent(here)
}

export async function api<T>(path: string, { method = "GET", body, redirectOn401 = true }: { method?: Method; body?: unknown; redirectOn401?: boolean } = {}): Promise<T> {
  if (!isLiveAuth) return await demoApi(method, path, body) as T
  const send = () => fetch(path, {
    method,
    credentials: "include",
    cache: "no-store",
    headers: body === undefined ? { Accept: "application/json" } : { Accept: "application/json", "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  let response = await send()
  // The access cookie is short-lived: rotate it once with the refresh cookie and retry.
  if (response.status === 401 && redirectOn401) {
    let restored: boolean
    try {
      restored = await restoreSession()
    } catch (e) {
      throw e instanceof AuthApiError ? new ApiError(e.status, e.message) : e
    }
    if (restored) response = await send()
    if (response.status === 401) {
      try {
        localStorage.removeItem("hl-me-cache-v1")
        localStorage.removeItem("hl-sidebar-sessions-v1")
      } catch { /* ignore */ }
      window.location.assign(loginUrl())
    }
  }
  const text = await response.text()
  let data: unknown = null
  if (text) {
    try { data = JSON.parse(text) } catch { data = text }
  }
  // FastAPI raises {detail}; core's own JSON errors say {error}.
  if (!response.ok) {
    const body = data as { detail?: unknown; error?: unknown } | null
    throw new ApiError(response.status, body?.detail ?? body?.error ?? data)
  }
  return data as T
}

// GET /api/me (core console/pages.py me_payload).
export type Scope = "none" | "own" | "all" | "aggregate"
export type Me = {
  user: { id: string; role: string; email?: string | null; name?: string | null; open_id?: string | null; must_change_password?: boolean; timezone?: string | null }
  auth_enabled: boolean
  scopes: Record<string, Scope>
  features: { live: boolean }
  nav: { group: string; items: { id: string; href: string }[] }[]
  plan_name: string | null
  org_name: string | null
  // IANA names. org_timezone null = the deployment default (default_timezone).
  org_timezone?: string | null
  default_timezone?: string
  lang: string
  build: string
}

// GET /api/login-options (core console/api.py login_options).
export type LoginOptions = {
  sso_providers: { key: "feishu" | "google" | "slack"; brand: "feishu" | "lark" | "google" | "slack"; url: string }[]
  error_codes: string[]
  slack_email_flow?: string
}

// What a failed request says on the page: core's own sentence where it wrote one for the reader
// (a 4xx), ours where the answer is a server fault or never came.
export function errorText(e: unknown, { preferDetail = false }: { preferDetail?: boolean } = {}): string {
  if (!(e instanceof ApiError)) return tr("无法连接服务器，请检查网络后重试。")
  if (e.status >= 500) return tr("服务暂时不可用（错误 {0}），请稍后重试。", [e.status])
  if (preferDetail && [403, 404, 409].includes(e.status) && typeof e.detail === "string" && e.detail.trim()) return e.detail
  if (e.status === 404) return tr("未找到该内容，可能已被删除或链接有误。")
  if (e.status === 403) return tr("你没有权限访问此内容。")
  return typeof e.detail === "string" && e.detail.trim() ? e.detail : tr("请求失败，请重试")
}
