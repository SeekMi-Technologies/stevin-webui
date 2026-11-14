// The console's one door to core. Same origin (Traefik sends /api and /auth to core), the
// session is core's httpOnly cookie, and errors come back FastAPI-style as {detail}.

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
  const response = await fetch(path, {
    method,
    credentials: "include",
    cache: "no-store",
    headers: body === undefined ? { Accept: "application/json" } : { Accept: "application/json", "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (response.status === 401 && redirectOn401) window.location.assign(loginUrl())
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
  user: { id: string; role: string; email?: string | null; name?: string | null; open_id?: string | null; must_change_password?: boolean }
  auth_enabled: boolean
  scopes: Record<string, Scope>
  features: { live: boolean }
  nav: { group: string; items: { id: string; href: string }[] }[]
  plan_name: string | null
  org_name: string | null
  lang: string
  build: string
}

// GET /api/login-options (core console/api.py login_options).
export type LoginOptions = {
  sso_providers: { key: "feishu" | "google" | "slack"; brand: "feishu" | "lark" | "google" | "slack"; url: string }[]
  error_codes: string[]
}
