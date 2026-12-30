// Adaptive polling intervals so active flows stay responsive while idle tabs stop hammering core.

const ACTIVE_INTEGRATION_SESSION = new Set(["starting", "pending", "committing"])
const ACTIVE_RUN_STATUS = new Set(["queued", "in_progress", "awaiting_approval"])

export const INTEGRATION_ACTIVE_POLL_MS = 2_500
export const SESSION_RECENT_WINDOW_MS = 5 * 60_000
export const SESSION_WARM_WINDOW_MS = 30 * 60_000

type PollProvider = {
  kind?: string
  connected?: boolean
  running?: boolean
  session?: { state?: string | null } | null
  publish?: { state?: string | null } | null
  sso?: { state?: string | null } | null
}

export function isIntegrationInProgress(provider: PollProvider | null | undefined): boolean {
  if (!provider) return false
  if (provider.session?.state && ACTIVE_INTEGRATION_SESSION.has(provider.session.state)) return true
  if (provider.publish?.state === "review_pending") return true
  if (provider.sso?.state === "pending") return true
  // A connected channel is only usable once its bot runs.
  if (provider.kind === "channel" && provider.connected && !provider.running && provider.session?.state !== "error") return true
  return false
}

export function integrationPollInterval(providers: readonly (PollProvider | null | undefined)[]): number | false {
  return providers.some(isIntegrationInProgress) ? INTEGRATION_ACTIVE_POLL_MS : false
}

// A run's session: soon while it works or waits for an approval, not once it is over.
export function runPollInterval(status: string | null | undefined): number | false {
  return status && ACTIVE_RUN_STATUS.has(status) ? 5_000 : false
}

export function automationEventsPollInterval(
  events: readonly { outcome?: string | null }[] | undefined,
  { activeMs = 10_000, idleMs = 60_000 }: { activeMs?: number; idleMs?: number } = {},
): number {
  if (events?.some((e) => e.outcome === "running")) return activeMs
  return idleMs
}

function latestTimestampMs(values: readonly (string | null | undefined)[]): number | null {
  let latest: number | null = null
  for (const raw of values) {
    if (!raw) continue
    const ms = Date.parse(raw)
    if (!Number.isFinite(ms)) continue
    if (latest === null || ms > latest) latest = ms
  }
  return latest
}

export function sessionsListPollInterval(
  sessions: readonly { last_at?: string | null }[] | undefined,
  now = Date.now(),
): number {
  const latest = sessions ? latestTimestampMs(sessions.map((s) => s.last_at)) : null
  if (latest !== null && now - latest <= SESSION_RECENT_WINDOW_MS) return 15_000
  return 60_000
}

export function sessionMessagesPollInterval(
  messages: readonly { created?: string | null }[] | undefined,
  now = Date.now(),
): number | false {
  const latest = messages ? latestTimestampMs(messages.map((m) => m.created)) : null
  if (latest === null) return false
  const age = now - latest
  if (age <= SESSION_RECENT_WINDOW_MS) return 5_000
  if (age <= SESSION_WARM_WINDOW_MS) return 30_000
  return false
}
