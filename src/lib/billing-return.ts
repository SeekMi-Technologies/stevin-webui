// Pure helpers for detecting and tracking returns from Stripe Checkout / Customer Portal
// (STV-202). Works both with explicit return query parameters (checkout=success&session_id=...,
// checkout=cancel, portal=return) and with the current backend's plain /usage return via a
// short-lived sessionStorage marker saved right before redirecting to Stripe.

export const PENDING_BILLING_KEY = "stevin:billing-pending"
export const PENDING_TTL_MS = 30 * 60_000
export const CONFIRM_POLL_MS = 1_500
export const CONFIRM_TIMEOUT_MS = 60_000
export const BACKGROUND_POLL_MS = 5_000
export const BACKGROUND_CHECK_MS = 60_000
export const SILENT_POLL_MS = 5_000
export const SILENT_CHECK_MS = 90_000

const RETURN_PARAMS = ["checkout", "session_id", "portal", "billing", "canceled"] as const

export type PendingBilling = {
  action: "checkout" | "portal"
  fromPlan: string
  targetTier?: string
  startedAt: number
  returnTo?: "plans"
}

export type BillingReturnSignal =
  | { kind: "checkout_success"; explicit?: true; sessionId?: string; fromPlan?: string; targetTier?: string }
  | { kind: "checkout_cancel" }
  | { kind: "portal_return"; fromPlan?: string; targetTier?: string }

export type BillingReturnState =
  | { status: "idle" }
  | { status: "canceled" }
  | { status: "refreshing" | "confirming" | "timeout"; signal: Exclude<BillingReturnSignal, { kind: "checkout_cancel" }> }
  | { status: "confirmed"; plan: string }

export function billingReturnRoute(route: string, pending: PendingBilling | null, now = Date.now()): string | null {
  if (route !== "settings/usage") return null
  return isFreshPending(pending, now) && pending.returnTo === "plans" ? "settings/plans" : null
}

export function initialBillingReturnState(signal: BillingReturnSignal | null): BillingReturnState {
  if (!signal) return { status: "idle" }
  if (signal.kind === "checkout_cancel") return { status: "canceled" }
  if (signal.kind === "checkout_success" && signal.explicit) return { status: "confirming", signal }
  return { status: "refreshing", signal }
}

export function settleBillingReturn(state: BillingReturnState, plan: string | undefined, fetchedAfterMount: boolean): BillingReturnState {
  if (state.status !== "refreshing" && state.status !== "confirming" && state.status !== "timeout") return state
  if (state.status === "refreshing" && !fetchedAfterMount) return state
  const { signal } = state
  if (plan && hasPlanChanged(signal.fromPlan, plan, signal.targetTier)) return { status: "confirmed", plan }
  if (state.status === "refreshing") return signal.targetTier ? state : { status: "idle" }
  return state
}

export function checkoutSessionId(path: string, search: string): string | undefined {
  if (path !== "/usage" && path !== "/settings/usage" && path !== "/settings/plans") return
  const signal = parseBillingReturn(search, null)
  if (signal?.kind === "checkout_success") return signal.sessionId
}

export function normalizePlan(plan: string | null | undefined): string {
  return (plan ?? "").trim().toLowerCase()
}

export function isFreshPending(pending: PendingBilling | null, now = Date.now()): pending is PendingBilling {
  if (!pending || typeof pending.startedAt !== "number") return false
  return now - pending.startedAt >= 0 && now - pending.startedAt <= PENDING_TTL_MS
}

export function parseBillingReturn(search: string, pending: PendingBilling | null, now = Date.now()): BillingReturnSignal | null {
  const params = new URLSearchParams(search)
  const checkout = params.get("checkout")?.toLowerCase()
  const portal = params.get("portal")?.toLowerCase()
  const billing = params.get("billing")?.toLowerCase()
  const canceled = params.get("canceled")?.toLowerCase()
  const sessionId = params.get("session_id")?.trim() || undefined
  const fresh = isFreshPending(pending, now) ? pending : null

  if (checkout === "cancel" || checkout === "canceled" || billing === "cancel" || billing === "canceled" || canceled === "1" || canceled === "true") {
    return { kind: "checkout_cancel" }
  }
  if (checkout === "success" || billing === "success" || sessionId) {
    return { kind: "checkout_success", explicit: true, sessionId, fromPlan: fresh?.fromPlan, targetTier: fresh?.targetTier }
  }
  if (portal === "return" || portal === "done" || portal === "1" || billing === "portal") {
    return { kind: "portal_return", fromPlan: fresh?.fromPlan, targetTier: fresh?.targetTier }
  }
  if (fresh) {
    return fresh.action === "checkout"
      ? { kind: "checkout_success", fromPlan: fresh.fromPlan, targetTier: fresh.targetTier }
      : { kind: "portal_return", fromPlan: fresh.fromPlan, targetTier: fresh.targetTier }
  }
  return null
}

export function stripBillingReturnParams(href: string): string {
  const qIndex = href.indexOf("?")
  if (qIndex === -1) return href
  const hashIndex = href.indexOf("#", qIndex)
  const path = href.slice(0, qIndex)
  const query = hashIndex === -1 ? href.slice(qIndex + 1) : href.slice(qIndex + 1, hashIndex)
  const hash = hashIndex === -1 ? "" : href.slice(hashIndex)
  const params = new URLSearchParams(query)
  let changed = false
  for (const key of RETURN_PARAMS) {
    if (params.has(key)) {
      params.delete(key)
      changed = true
    }
  }
  if (!changed) return href
  const nextQuery = params.toString()
  return `${path}${nextQuery ? `?${nextQuery}` : ""}${hash}`
}

export function hasPlanChanged(fromPlan: string | undefined, currentPlan: string | undefined, targetTier?: string): boolean {
  const cur = normalizePlan(currentPlan)
  if (!cur) return false
  const target = normalizePlan(targetTier)
  if (target) return cur === target && cur !== normalizePlan(fromPlan)
  const prev = normalizePlan(fromPlan)
  return !!prev && cur !== prev
}

export function savePendingBilling(pending: PendingBilling): void {
  try {
    sessionStorage.setItem(PENDING_BILLING_KEY, JSON.stringify(pending))
  } catch {
    // Storage may be unavailable in restricted contexts; URL return params still work.
  }
}

export function readPendingBilling(now = Date.now()): PendingBilling | null {
  try {
    const raw = sessionStorage.getItem(PENDING_BILLING_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as PendingBilling
    if (!isFreshPending(parsed, now)) {
      sessionStorage.removeItem(PENDING_BILLING_KEY)
      return null
    }
    return parsed
  } catch {
    return null
  }
}

export function clearPendingBilling(): void {
  try {
    sessionStorage.removeItem(PENDING_BILLING_KEY)
  } catch {
    // ignore
  }
}
