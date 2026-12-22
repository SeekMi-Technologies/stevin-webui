// Stale-while-revalidate snapshot of the sidebar's recent sessions list (GET /api/sessions),
// scoped to both userId and logoutGeneration so switching accounts or signing out in any tab
// invalidates it immediately.
import type { SessionListResponse } from "@/lib/sessions"

export const SIDEBAR_SESSIONS_CACHE_KEY = "hl-sidebar-sessions-v1"
const CACHE_VERSION = 1

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">

type Envelope = {
  v: number
  userId: string
  generation: string
  data: SessionListResponse
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage
  } catch {
    return null
  }
}

function isValidResponse(value: unknown): value is SessionListResponse {
  if (!value || typeof value !== "object") return false
  const candidate = value as Partial<SessionListResponse>
  if (!Array.isArray(candidate.sessions)) return false
  if (candidate.next_before_id !== null && typeof candidate.next_before_id !== "number") return false
  return candidate.sessions.every(
    (s) => !!s && typeof s === "object" && typeof s.session_id === "string" && typeof s.title === "string",
  )
}

export function readCachedSidebarSessions(
  userId: string,
  generation: string,
  storage: StorageLike | null = defaultStorage(),
): SessionListResponse | undefined {
  if (!storage || !userId) return undefined
  try {
    const raw = storage.getItem(SIDEBAR_SESSIONS_CACHE_KEY)
    if (!raw) return undefined
    const parsed = JSON.parse(raw) as Partial<Envelope>
    if (parsed?.v !== CACHE_VERSION) return undefined
    if (parsed.userId !== userId || parsed.generation !== generation) return undefined
    return isValidResponse(parsed.data) ? parsed.data : undefined
  } catch {
    return undefined
  }
}

export function writeCachedSidebarSessions(
  userId: string,
  generation: string,
  data: SessionListResponse,
  storage: StorageLike | null = defaultStorage(),
): void {
  if (!storage || !userId || !isValidResponse(data)) return
  try {
    const envelope: Envelope = { v: CACHE_VERSION, userId, generation, data }
    storage.setItem(SIDEBAR_SESSIONS_CACHE_KEY, JSON.stringify(envelope))
  } catch {
    // Private browsing or quota full: fall back to live network fetch.
  }
}

export function writeCachedSidebarSessionsIfFresh(
  userId: string,
  capturedGeneration: string,
  currentGeneration: () => string,
  currentUserId: () => string,
  isSigningOutNow: () => boolean,
  data: SessionListResponse,
  storage: StorageLike | null = defaultStorage(),
): boolean {
  if (!userId || isSigningOutNow() || capturedGeneration !== currentGeneration() || currentUserId() !== userId) {
    return false
  }
  writeCachedSidebarSessions(userId, capturedGeneration, data, storage)
  return true
}

export function clearCachedSidebarSessions(storage: StorageLike | null = defaultStorage()): void {
  if (!storage) return
  try {
    storage.removeItem(SIDEBAR_SESSIONS_CACHE_KEY)
  } catch {
    // Ignore storage access failures.
  }
}
