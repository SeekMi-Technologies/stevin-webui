// Stale-while-revalidate snapshot of GET /api/me for the current origin, keyed against the
// logout generation so signing out in any tab invalidates it immediately. Never holds tokens
// or secrets; lets returning loads render the real shell and fire page queries in parallel
// with /api/me instead of waiting behind it.
import type { Me } from "@/lib/api"

export const ME_CACHE_KEY = "hl-me-cache-v1"
const ME_CACHE_VERSION = 1

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">

type Envelope = {
  v: number
  generation: string
  me: Me
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage
  } catch {
    return null
  }
}

function isValidMe(value: unknown): value is Me {
  if (!value || typeof value !== "object") return false
  const candidate = value as Partial<Me>
  if (!candidate.user || typeof candidate.user !== "object") return false
  if (typeof candidate.user.id !== "string" || !candidate.user.id) return false
  if (typeof candidate.user.role !== "string") return false
  if (!candidate.scopes || typeof candidate.scopes !== "object" || Array.isArray(candidate.scopes)) return false
  if (!Array.isArray(candidate.nav)) return false
  if (candidate.user.must_change_password) return false
  return true
}

export function readCachedMe(generation: string, storage: StorageLike | null = defaultStorage()): Me | undefined {
  if (!storage) return undefined
  try {
    const raw = storage.getItem(ME_CACHE_KEY)
    if (!raw) return undefined
    const parsed = JSON.parse(raw) as Partial<Envelope>
    if (parsed?.v !== ME_CACHE_VERSION) return undefined
    if (parsed.generation !== generation) return undefined
    return isValidMe(parsed.me) ? parsed.me : undefined
  } catch {
    return undefined
  }
}

export function writeCachedMe(me: Me, generation: string, storage: StorageLike | null = defaultStorage()): void {
  if (!storage) return
  if (me.user.must_change_password) {
    clearCachedMe(storage)
    return
  }
  try {
    const envelope: Envelope = { v: ME_CACHE_VERSION, generation, me }
    storage.setItem(ME_CACHE_KEY, JSON.stringify(envelope))
  } catch {
    // Private browsing or quota full: fall back to cold /api/me load.
  }
}

export function writeCachedMeIfFresh(
  me: Me,
  capturedGeneration: string,
  currentGeneration: () => string,
  isSigningOutNow: () => boolean,
  storage: StorageLike | null = defaultStorage(),
): boolean {
  if (isSigningOutNow() || capturedGeneration !== currentGeneration()) return false
  writeCachedMe(me, capturedGeneration, storage)
  return true
}

export function clearCachedMe(storage: StorageLike | null = defaultStorage()): void {
  if (!storage) return
  try {
    storage.removeItem(ME_CACHE_KEY)
  } catch {
    // Ignore storage access failures.
  }
}
