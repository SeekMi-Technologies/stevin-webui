// Recover automatically when an open tab tries to load a hashed chunk removed by a newer deploy.
// A short sessionStorage cooldown scoped to build + failed resource prevents infinite reload loops
// when a chunk is genuinely broken, and unrelated chunks succeeding never clear another chunk's lock.
export const CHUNK_RELOAD_KEY = "hl-chunk-reload-v1"
export const CHUNK_RELOAD_COOLDOWN_MS = 30_000

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">

type ReloadRecord = {
  path: string
  at: number
  build?: string
  resource?: string
}

const CHUNK_ERROR_PATTERNS = [
  /failed to fetch dynamically imported module/i,
  /error loading dynamically imported module/i,
  /importing a module script failed/i,
  /unable to preload css/i,
  /loading (?:css )?chunk \S+ failed/i,
  /chunkloaderror/i,
]

let backgroundPreloadDepth = 0
let activeNavigationDepth = 0

export function enterBackgroundPreload(): () => void {
  backgroundPreloadDepth += 1
  let left = false
  return () => {
    if (left) return
    left = true
    backgroundPreloadDepth = Math.max(0, backgroundPreloadDepth - 1)
  }
}

export function enterActiveNavigationLoad(): () => void {
  activeNavigationDepth += 1
  let left = false
  return () => {
    if (left) return
    left = true
    activeNavigationDepth = Math.max(0, activeNavigationDepth - 1)
  }
}

export function isBackgroundPreloadOnly(): boolean {
  return backgroundPreloadDepth > 0 && activeNavigationDepth === 0
}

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

export function chunkResourceFromError(error: unknown): string | undefined {
  const text = errorMessage(error)
  if (!text) return undefined
  const urlMatch = text.match(/https?:\/\/[^\s"'<>)]+/i)
  if (urlMatch) {
    try {
      const url = new URL(urlMatch[0])
      return url.pathname
    } catch {
      return urlMatch[0]
    }
  }
  const assetMatch = text.match(/(?:\/?assets\/[^\s"'<>)]+\.(?:js|mjs|css))/i)
  if (assetMatch) return assetMatch[0].startsWith("/") ? assetMatch[0] : `/${assetMatch[0]}`
  return undefined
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

export function currentBuildId(): string {
  try {
    if (typeof document === "undefined") return ""
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]')
    return script?.getAttribute("src") ?? ""
  } catch {
    return ""
  }
}

export function tryChunkReload(options: {
  now?: number
  online?: boolean
  path?: string
  build?: string
  resource?: string
  storage?: StorageLike | null
  reload?: () => void
} = {}): boolean {
  const online = options.online ?? (typeof navigator === "undefined" ? true : navigator.onLine)
  if (!online) return false

  const now = options.now ?? Date.now()
  const path = options.path ?? defaultPath()
  const build = options.build ?? currentBuildId()
  const resource = options.resource ?? path
  const storage = options.storage === undefined ? defaultStorage() : options.storage
  const reload = options.reload ?? (() => window.location.reload())

  if (!storage) return false

  try {
    const raw = storage.getItem(CHUNK_RELOAD_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ReloadRecord>
      const sameBuild = (parsed.build ?? "") === build
      const sameTarget = parsed.resource ? parsed.resource === resource : parsed.path === path
      if (sameBuild && sameTarget && typeof parsed.at === "number" && now - parsed.at < CHUNK_RELOAD_COOLDOWN_MS) {
        return false
      }
    }
    storage.setItem(CHUNK_RELOAD_KEY, JSON.stringify({ path, at: now, build, resource } satisfies ReloadRecord))
  } catch {
    return false
  }

  reload()
  return true
}

export function clearChunkReloadMarker(
  storageOrOptions:
    | StorageLike
    | null
    | { storage?: StorageLike | null; resource?: string; build?: string } = defaultStorage(),
): void {
  const isOptions =
    storageOrOptions !== null &&
    typeof storageOrOptions === "object" &&
    !("getItem" in storageOrOptions)
  const storage = isOptions
    ? (storageOrOptions.storage === undefined ? defaultStorage() : storageOrOptions.storage)
    : storageOrOptions
  const resource = isOptions ? storageOrOptions.resource : undefined
  const build = isOptions ? (storageOrOptions.build ?? currentBuildId()) : undefined

  if (!storage) return
  try {
    if (!resource) {
      storage.removeItem(CHUNK_RELOAD_KEY)
      return
    }
    const raw = storage.getItem(CHUNK_RELOAD_KEY)
    if (!raw) return
    const parsed = JSON.parse(raw) as Partial<ReloadRecord>
    const buildChanged = build !== undefined && (parsed.build ?? "") !== build
    const sameResource = !parsed.resource || parsed.resource === resource
    if (buildChanged || sameResource) {
      storage.removeItem(CHUNK_RELOAD_KEY)
    }
  } catch {
    // Ignore storage access failures.
  }
}
