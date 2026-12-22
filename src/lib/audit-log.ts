// Organization audit log classification, readable formatting, CSV export, and demo store.

export type AuditCategory = "permission" | "member" | "model" | "package" | "setting"

export type AuditItem = {
  id: string
  category: AuditCategory
  who: string
  what: string
  to: string
  at: string
  ts: string
}

export type AuditDirectoryState = "loading" | "error" | "forbidden" | "ready"

export type AuditPersonLike = {
  id: string
  open_id?: string | null
  email?: string | null
  name?: string | null
}

export type AuditPersonLabels = {
  member: string
  loading: string
  unavailable: string
  removed: string
}

/**
 * Resolve an actor/target reference against the member directory.
 * Only labels an unresolved ID as "removed" when the directory actually loaded (`ready`);
 * while loading or when the directory request failed/was forbidden, returns a neutral
 * placeholder without exposing raw internal IDs or fabricating removal.
 */
export function resolveAuditPerson(
  ref: string,
  folk: readonly AuditPersonLike[],
  directoryState: AuditDirectoryState,
  labels: AuditPersonLabels,
): string {
  const match = folk.find((x) => x.id === ref || x.open_id === ref || x.email === ref)
  if (match) return match.name || match.email || labels.member
  if (ref.includes("@")) return ref
  if (directoryState === "ready") return labels.removed
  if (directoryState === "loading") return labels.loading
  return labels.unavailable
}

export function classifyAuditAction(entry: { action?: string; permission?: string }): AuditCategory {
  const action = entry.action ?? ""
  if (entry.permission || action.startsWith("permission")) return "permission"
  if (action.startsWith("user.")) return "member"
  if (action.startsWith("model.")) return "model"
  if (action.startsWith("pkg_allow")) return "package"
  return "setting"
}

const KNOWN_MODELS: Record<string, string> = {
  "claude-opus-4-6": "Claude Opus 4.6",
  "claude-sonnet-4-6": "Claude Sonnet 4.6",
  "claude-opus-4-5": "Claude Opus 4.5",
  "claude-sonnet-4-5": "Claude Sonnet 4.5",
  "claude-haiku-4-5": "Claude Haiku 4.5",
  "claude-3-7-sonnet": "Claude 3.7 Sonnet",
  "claude-3-5-sonnet": "Claude 3.5 Sonnet",
  "claude-3-5-haiku": "Claude 3.5 Haiku",
  "gpt-5.2": "GPT-5.2",
  "gpt-5.1": "GPT-5.1",
  "gpt-5.1-mini": "GPT-5.1 Mini",
  "gpt-5": "GPT-5",
  "gpt-5-mini": "GPT-5 Mini",
  "gpt-4o": "GPT-4o",
  "gpt-4o-mini": "GPT-4o Mini",
  "gpt-realtime": "GPT Realtime",
  "gemini-2.5-pro": "Gemini 2.5 Pro",
  "gemini-2.5-flash": "Gemini 2.5 Flash",
  "o3": "o3",
  "o4-mini": "o4-mini",
}

/** Format internal model slugs (e.g. `anthropic/claude-sonnet-4-5-20250929`) into readable names. */
export function humanizeModelId(value: string, defaultLabel = "跟随默认"): string {
  const raw = value.trim()
  if (!raw) return ""
  if (raw === "deployment-default" || raw === "default") return defaultLabel
  const withoutProvider = raw.includes("/") ? raw.slice(raw.lastIndexOf("/") + 1) : raw
  const withoutDate = withoutProvider.replace(/-\d{8}$/, "")
  const key = withoutDate.toLowerCase()
  if (KNOWN_MODELS[key]) return KNOWN_MODELS[key]
  if (key.startsWith("claude-") || key.startsWith("gpt-") || key.startsWith("gemini-")) {
    return withoutDate
      .split("-")
      .map((part) => {
        const lower = part.toLowerCase()
        if (lower === "gpt") return "GPT"
        if (lower === "claude") return "Claude"
        if (lower === "gemini") return "Gemini"
        if (lower === "mini" || lower === "pro" || lower === "flash" || lower === "sonnet" || lower === "opus" || lower === "haiku") {
          return lower[0].toUpperCase() + lower.slice(1)
        }
        return part
      })
      .join(" ")
  }
  const brands: Record<string, string> = {
    deepseek: "DeepSeek",
    qwen: "Qwen",
    llama: "Llama",
    mistral: "Mistral",
    kimi: "Kimi",
    glm: "GLM",
    grok: "Grok",
  }
  const [brand, ...parts] = withoutDate.split("-")
  if (brands[brand.toLowerCase()]) {
    return [brands[brand.toLowerCase()], ...parts.map((part) => {
      const lower = part.toLowerCase()
      if (/^v\d+$/i.test(part)) return part.toUpperCase()
      if (/^\d+b$/i.test(part)) return `${part.slice(0, -1)}B`
      if (/^[a-z]+$/.test(lower)) return lower[0].toUpperCase() + lower.slice(1)
      return part
    })].join(" ")
  }
  return raw
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`
  return value
}

export function exportAuditCsv(
  items: readonly AuditItem[],
  categoryLabel: (c: AuditCategory) => string,
  headers: readonly [string, string, string, string, string] = ["类型", "操作人", "时间", "操作", "变更详情"]
): string {
  const rows = [
    headers.map(escapeCsvCell).join(","),
    ...items.map((item) =>
      [categoryLabel(item.category), item.who, item.at, item.what, item.to]
        .map(escapeCsvCell)
        .join(",")
    ),
  ]
  return `\uFEFF${rows.join("\r\n")}`
}

let demoAuditEntries: AuditItem[] | null = null

export function getDemoAuditEntries(seed: () => AuditItem[]): AuditItem[] {
  if (!demoAuditEntries) demoAuditEntries = seed()
  return demoAuditEntries
}

export function appendDemoAuditEntries(entries: AuditItem[], seed: () => AuditItem[]): AuditItem[] {
  const current = getDemoAuditEntries(seed)
  demoAuditEntries = [...entries, ...current]
  return demoAuditEntries
}
