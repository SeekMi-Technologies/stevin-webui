export type AuthProvider = "feishu" | "google" | "slack"
export type SsoProvider =
  | { provider: "feishu"; brand: "feishu" | "lark" }
  | { provider: "google"; brand: "google" }
  | { provider: "slack"; brand: "slack" }

export type AuthUser = { id: string; email: string; role: string; must_change_password: boolean }
export type TokenPair = { access_token: string; refresh_token: string; token_type: "bearer" }
export type AuthResponse = TokenPair & { user: AuthUser }
export type SessionUser = Pick<AuthUser, "id" | "role">
export type EmailStartResponse = { status: string }

export const AUTH_ENDPOINTS = {
  login: "/auth/login",
  emailStart: "/auth/email/start",
  emailVerify: "/auth/email/verify",
  me: "/auth/me",
  refresh: "/auth/refresh",
  logout: "/auth/logout",
} as const

// Both production and dev sign in against live core by default; pass VITE_AUTH_MODE=demo for
// the click-through demo.
export const isLiveAuth = (import.meta.env.VITE_AUTH_MODE ?? "live") === "live"

export class AuthApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = "AuthApiError"
    this.status = status
  }
}

function authFetch(path: string, method: "GET" | "POST", body?: object, signal?: AbortSignal): Promise<Response> {
  return fetch(path, {
    method,
    credentials: "include",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    cache: "no-store",
    signal,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
}

async function request<T>(path: string, method: "GET" | "POST", body?: object, signal?: AbortSignal): Promise<T> {
  const response = await authFetch(path, method, body, signal)
  const data: unknown = await response.json()
  if (!response.ok) {
    const detail = data && typeof data === "object" && "detail" in data ? data.detail : null
    throw new AuthApiError(typeof detail === "string" ? detail : "Authentication request failed", response.status)
  }
  return data as T
}

const demoPause = () => new Promise<void>((resolve) => setTimeout(resolve, 350))
const demoTokens: TokenPair = { access_token: "", refresh_token: "", token_type: "bearer" }
const demoResponse = (email: string): AuthResponse => ({
  ...demoTokens,
  user: { id: "demo", email, role: "owner", must_change_password: false },
})

// A password and an emailed code are two doors into the same session: core answers both
// with the same cookies and the same token pair + user.
export async function passwordLogin(body: { email: string; password: string }): Promise<AuthResponse> {
  if (isLiveAuth) return request(AUTH_ENDPOINTS.login, "POST", body)
  await demoPause()
  if (!body.password || body.password === "wrong") throw new AuthApiError("invalid email or password", 401)
  return demoResponse(body.email)
}

export async function sendEmailCode(body: { email: string }): Promise<EmailStartResponse> {
  if (isLiveAuth) return request(AUTH_ENDPOINTS.emailStart, "POST", body)
  await demoPause()
  return { status: "If the account can sign in, a code has been sent." }
}

export async function verifyEmailCode(body: { email: string; code: string }): Promise<AuthResponse> {
  if (isLiveAuth) return request(AUTH_ENDPOINTS.emailVerify, "POST", body)
  await demoPause()
  if (!/^[0-9]{6}$/.test(body.code) || body.code === "000000") {
    throw new AuthApiError("invalid or expired code", 401)
  }
  return demoResponse(body.email)
}

export async function getSession(): Promise<SessionUser> {
  if (isLiveAuth) return request(AUTH_ENDPOINTS.me, "GET")
  return { id: "demo", role: "owner" }
}

export async function refreshSession(body: { refresh_token?: string } = {}): Promise<TokenPair> {
  if (isLiveAuth) return request(AUTH_ENDPOINTS.refresh, "POST", body)
  return demoTokens
}

// The access cookie lives 15 minutes, the refresh cookie 14 days. Cookie writers (refresh,
// logout) take one Web Lock shared with core's own console (static/app.js) across tabs: a
// refresh token is single-use, so two tabs rotating it at once would sign each other out.
// Logout bumps a localStorage generation so a rotation queued in any tab stands down.
const AUTH_LOCK = "hl-auth-cookie-writer"
export const LOGOUT_GENERATION = "hl-logout-generation"
let restoring: Promise<boolean> | null = null
let signingOut = false
const logoutListeners = new Set<() => void>()
const logoutFailedListeners = new Set<() => void>()

export function isSigningOut(): boolean {
  return signingOut
}

export function logoutGeneration(): string {
  try { return localStorage.getItem(LOGOUT_GENERATION) ?? "" } catch { return "" }
}

export function onLogoutGenerationChange(listener: () => void): () => void {
  logoutListeners.add(listener)
  const onStorage = (event: StorageEvent) => {
    if (event.key === LOGOUT_GENERATION || event.key === null) listener()
  }
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage)
  return () => {
    logoutListeners.delete(listener)
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage)
  }
}

// A sign-out core never confirmed leaves the cookies valid, so the session has to be read again.
export function onLogoutFailed(listener: () => void): () => void {
  logoutFailedListeners.add(listener)
  return () => { logoutFailedListeners.delete(listener) }
}

// A deadline only for silent rotation; logout waits as long as it takes, because giving up
// would leave the cookies valid.
async function withAuthLock<T>(work: (signal: AbortSignal) => Promise<T>, deadlineMs?: number): Promise<T> {
  const controller = new AbortController()
  const timer = deadlineMs === undefined ? undefined : setTimeout(() => controller.abort(), deadlineMs)
  try {
    if (globalThis.navigator?.locks) return await navigator.locks.request(AUTH_LOCK, { signal: controller.signal }, () => work(controller.signal))
    return await work(controller.signal)
  } finally {
    clearTimeout(timer)
  }
}

// After a 401: true once the session is good again (another tab already rotated, or this one
// did), false when it is gone. Concurrent callers share one attempt. Without Web Locks there is
// no safe cross-tab rotation, so the caller falls back to /login, as core's console does.
export function restoreSession(): Promise<boolean> {
  if (!isLiveAuth || signingOut || !globalThis.navigator?.locks) return Promise.resolve(false)
  if (restoring) return restoring
  const generation = logoutGeneration()
  const current = () => !signingOut && generation === logoutGeneration()
  restoring = withAuthLock(async (signal) => {
    if (!current()) return false
    const me = await authFetch(AUTH_ENDPOINTS.me, "GET", undefined, signal)
    if (!current()) return false
    if (me.ok) return true
    if (me.status !== 401) throw new AuthApiError("Session check unavailable", me.status)
    const refreshed = await authFetch(AUTH_ENDPOINTS.refresh, "POST", {}, signal)
    if (!current() || refreshed.status === 401) return false
    if (!refreshed.ok) throw new AuthApiError("Session restoration unavailable", refreshed.status)
    return true
  }, 8000).finally(() => { restoring = null })
  return restoring
}

export async function logout(): Promise<{ status: string }> {
  try {
    localStorage.removeItem("hl-me-cache-v1")
    localStorage.removeItem("hl-sidebar-sessions-v1")
  } catch { /* ignore */ }
  if (!isLiveAuth) return { status: "logged out" }
  signingOut = true
  try { localStorage.setItem(LOGOUT_GENERATION, crypto.randomUUID()) } catch { /* server-side revocation still applies */ }
  for (const listener of logoutListeners) listener()
  try {
    return await withAuthLock((signal) => request(AUTH_ENDPOINTS.logout, "POST", undefined, signal))
  } catch (error) {
    signingOut = false
    for (const listener of logoutFailedListeners) listener()
    throw error
  }
}

export function sanitizeNext(raw: string | null): string {
  if (!raw) return "/"
  try {
    const decoded = decodeURIComponent(raw)
    const unsafeCharacter = [...decoded].some((char) => char === "\\" || char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)
    if (!decoded.startsWith("/") || decoded.startsWith("//") || unsafeCharacter) return "/"
    const url = new URL(raw, window.location.origin)
    const decodedUrl = new URL(decoded, window.location.origin)
    if ([url, decodedUrl].some((candidate) => candidate.origin !== window.location.origin || candidate.pathname.startsWith("//") || /^\/(login|auth)(\/|$)/.test(candidate.pathname))) return "/"
    return url.pathname + url.search + url.hash
  } catch {
    return "/"
  }
}

export function ssoStartUrl(provider: AuthProvider, next: string | null = null): string {
  return "/auth/sso/" + provider + "/start?next=" + encodeURIComponent(sanitizeNext(next))
}

export function completeSignIn(response: AuthResponse, next: string | null) {
  if (isLiveAuth) {
    window.location.assign(response.user.must_change_password ? "/account" : sanitizeNext(next))
  } else {
    window.location.assign("/")
  }
}
