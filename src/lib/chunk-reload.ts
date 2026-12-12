// Recover automatically when an open tab tries to load a hashed chunk removed by a newer deploy.
// A short sessionStorage cooldown prevents infinite reload loops when a chunk is genuinely broken.
export const CHUNK_RELOAD_KEY = "hl-chunk-reload-v1"
export const CHUNK_RELOAD_COOLDOWN_MS = 30_000

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">

type ReloadRecord = {
  path: string
  at: number
}

const CHUNK_ERROR_PATTERNS = [
  /failed to fetch dynamically imported module/i,
  /error loading dynamically imported module/i,
  /importing a module script failed/i,
  /unable to preload css/i,
  /loading (?:css )?chunk \S+ failed/i,
  /chunkloaderror/i,
]

function errorMessage(error: unknown): string {
  if (typeof error === "string") return error
  if (error && typeof error === "object") {
    const { name, message } = error as { name?: unknown; message?: unknown }
    return `${typeof name === "string" ? name : ""} ${typeof message === "string" ? message : ""}`.trim()
  }
  return ""
}

export function isChunkLoadError(error: unknown): boolean {
  const text = errorMessage(error)
  return text.length > 0 && CHUNK_ERROR_PATTERNS.some((pattern) => pattern.test(text))
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage
  } catch {
    return null
  }
}

function defaultPath(): string {
  try {
    return typeof window === "undefined" ? "/" : window.location.pathname + window.location.search
  } catch {
    return "/"
  }
}

export function tryChunkReload(options: {
  now?: number
  online?: boolean
  path?: string
  storage?: StorageLike | null
  reload?: () => void
} = {}): boolean {
  const online = options.online ?? (typeof navigator === "undefined" ? true : navigator.onLine)
  if (!online) return false

  const now = options.now ?? Date.now()
  const path = options.path ?? defaultPath()
  const storage = options.storage === undefined ? defaultStorage() : options.storage
  const reload = options.reload ?? (() => window.location.reload())

  if (!storage) return false

  try {
    const raw = storage.getItem(CHUNK_RELOAD_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ReloadRecord>
      if (parsed.path === path && typeof parsed.at === "number" && now - parsed.at < CHUNK_RELOAD_COOLDOWN_MS) {
        return false
      }
    }
    storage.setItem(CHUNK_RELOAD_KEY, JSON.stringify({ path, at: now } satisfies ReloadRecord))
  } catch {
    return false
  }

  reload()
  return true
}

export function clearChunkReloadMarker(storage: StorageLike | null = defaultStorage()): void {
  if (!storage) return
  try {
    storage.removeItem(CHUNK_RELOAD_KEY)
  } catch {
    // Ignore storage access failures.
  }
}
