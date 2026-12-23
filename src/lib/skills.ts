// Core's skills (console/routers/skills.py): GET /api/skills (team, mine, and for an
// administrator everyone else's personal ones), GET /api/skills/{publisher}/{name}, and the
// writes: create, edit (a new revision), enable, roll back, publish, unpin, delete, sync.
import type { Provider } from "@/lib/integrations"

export type SkillRow = {
  name: string
  title?: string
  publisher: string
  resource_id: string
  revision: string
  revisions: number
  blurb: string
  scopes: string[]
  refs: string[]
  enabled: boolean
  status: string
  pinned: boolean
  required_by: string[]
  owner: string
  url: string
}
// What keeps an enabled skill from working. Its scopes are Feishu's: they need the workspace's
// Feishu or Lark app up and granted. A workspace that never set one up is not told so on every skill.
export type SkillIssue = { kind: "invalid" } | { kind: "disconnected" | "ungranted"; provider: Provider }
export function skillIssue(s: Pick<SkillRow, "enabled" | "status" | "scopes">, providers: Provider[] = []): SkillIssue | null {
  if (!s.enabled) return null
  if (s.status === "invalid" || s.status === "failed") return { kind: "invalid" }
  if (!s.scopes.length) return null
  const provider = providers.find((p) => (p.id === "feishu" || p.id === "lark") && p.owns_row && (p.connected || (!!p.status && p.status !== "not connected")))
  if (!provider) return null
  if (!provider.connected) return { kind: "disconnected", provider }
  const ungranted = provider.permissions?.some((f) => f.state === "missing" && (f.missing.length ? f.missing : f.scopes).some((scope) => s.scopes.includes(scope)))
  return ungranted ? { kind: "ungranted", provider } : null
}

export type SkillsView = { team: SkillRow[]; mine: SkillRow[]; others?: SkillRow[]; repo: string }
export type SkillDetail = Omit<SkillRow, "revisions"> & {
  body: string
  body_html: string
  ref_files: { name: string; text: string; html: string }[]
  revisions: { revision: string; created: string; active: boolean; source: Record<string, string> }[]
  writable: boolean
  can_team: boolean
  // The SKILL.md a writer edits (core #1082); "" for a reader, or from an older core.
  content?: string
}

// /skills/<publisher>/<name>[?owner=…] — `owner` addresses another person's personal skill.
export const skillPath = (s: { publisher: string; name: string }) => `${s.publisher}/${encodeURIComponent(s.name)}`
export const skillApi = (s: { publisher: string; name: string }, owner = "") => `/api/skills/${skillPath(s)}${owner ? `?owner=${encodeURIComponent(owner)}` : ""}`

const SKILL_ACRONYMS: Record<string, string> = {
  ai: "AI", api: "API", bi: "BI", ci: "CI", csv: "CSV", docx: "DOCX",
  github: "GitHub", html: "HTML", json: "JSON", mcp: "MCP", ocr: "OCR",
  pdf: "PDF", ppt: "PPT", pptx: "PPTX", pr: "PR", qa: "QA", sql: "SQL",
  ui: "UI", url: "URL", ux: "UX", xlsx: "XLSX",
}

export type SkillRefDraft = {
  key: number
  name: string
  text: string
}

export type SkillRefIssue = {
  key: number
  kind: "empty" | "duplicate"
  path: string
}

export type SkillRefValidation =
  | { ok: true; files: Record<string, string>; issues: []; issuesByKey: Record<number, SkillRefIssue> }
  | { ok: false; files: null; issues: SkillRefIssue[]; issuesByKey: Record<number, SkillRefIssue> }

export function normalizeSkillRefPath(raw: string): string {
  return raw
    .trim()
    .replace(/\\/g, "/")
    .replace(/^(?:\.\/|\/)+/, "")
    .replace(/\/{2,}/g, "/")
}

/**
 * Validates reference file drafts before saving or creating a skill.
 * Rejects blank paths and paths that collide after normalization so nothing is silently
 * dropped or overwritten by Object.fromEntries.
 */
export function validateSkillRefs(refs: readonly SkillRefDraft[]): SkillRefValidation {
  const issues: SkillRefIssue[] = []
  const issuesByKey: Record<number, SkillRefIssue> = {}
  const byPath = new Map<string, SkillRefDraft[]>()

  for (const ref of refs) {
    const path = normalizeSkillRefPath(ref.name)
    if (!path) {
      const issue: SkillRefIssue = { key: ref.key, kind: "empty", path: "" }
      issues.push(issue)
      issuesByKey[ref.key] = issue
      continue
    }
    const group = byPath.get(path)
    if (group) group.push(ref)
    else byPath.set(path, [ref])
  }

  for (const [path, group] of byPath) {
    if (group.length > 1) {
      for (const ref of group) {
        const issue: SkillRefIssue = { key: ref.key, kind: "duplicate", path }
        issues.push(issue)
        issuesByKey[ref.key] = issue
      }
    }
  }

  if (issues.length > 0) {
    return { ok: false, files: null, issues, issuesByKey }
  }

  const files: Record<string, string> = {}
  for (const ref of refs) {
    files[normalizeSkillRefPath(ref.name)] = ref.text
  }
  return { ok: true, files, issues: [], issuesByKey }
}

export function suggestUniqueRefPath(path: string, usedPaths: ReadonlySet<string>): string {
  const normalized = normalizeSkillRefPath(path) || "references/file.txt"
  if (!usedPaths.has(normalized)) return normalized
  const slash = normalized.lastIndexOf("/")
  const dir = slash >= 0 ? normalized.slice(0, slash + 1) : ""
  const base = slash >= 0 ? normalized.slice(slash + 1) : normalized
  const dot = base.lastIndexOf(".")
  const stem = dot > 0 ? base.slice(0, dot) : base
  const ext = dot > 0 ? base.slice(dot) : ""
  let n = 2
  while (usedPaths.has(`${dir}${stem}-${n}${ext}`)) n += 1
  return `${dir}${stem}-${n}${ext}`
}

export function mergeUploadedRefs(
  existing: readonly SkillRefDraft[],
  incoming: readonly { name: string; text: string }[],
  mode: "rename" | "replace",
  nextKey: () => number,
): { refs: SkillRefDraft[]; focusKey: number | null } {
  const result = existing.map((r) => ({ ...r }))
  const used = new Set(result.map((r) => normalizeSkillRefPath(r.name)).filter(Boolean))
  let focusKey: number | null = null

  for (const item of incoming) {
    const normalized = normalizeSkillRefPath(item.name)
    if (mode === "replace") {
      const idx = result.findIndex((r) => normalizeSkillRefPath(r.name) === normalized)
      if (idx >= 0) {
        result[idx] = { ...result[idx], name: normalized, text: item.text }
        if (focusKey === null) focusKey = result[idx].key
        continue
      }
      const key = nextKey()
      result.push({ key, name: normalized, text: item.text })
      used.add(normalized)
      if (focusKey === null) focusKey = key
    } else {
      const uniqueName = suggestUniqueRefPath(normalized, used)
      const key = nextKey()
      result.push({ key, name: uniqueName, text: item.text })
      used.add(uniqueName)
      if (focusKey === null) focusKey = key
    }
  }

  return { refs: result, focusKey }
}

export function skillReadableMain(skill: Pick<SkillDetail, "writable" | "content" | "body">): string {
  if (!skill.writable) return skill.body
  return skill.content || skill.body
}

export function skillDisplayTitle(title: string | undefined, name: string): string {
  if (title?.trim()) return title.trim()
  if (!/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/.test(name)) return name
  const parts = name.split(/[-_]+/).filter(Boolean)
  if (!parts.length) return name
  return parts
    .map((word, i) => SKILL_ACRONYMS[word] ?? (i === 0 ? word[0].toUpperCase() + word.slice(1) : word))
    .join(" ")
}

export type SkillIconKind = "contacts" | "mail" | "chat" | "slides" | "doc" | "table" | "code" | "calendar" | "web" | "media" | "personal" | "team" | "default"

export function skillIconKind(name: string, section?: "team" | "mine" | "others"): SkillIconKind {
  const s = name.toLowerCase()
  if (/(contact|member|people|user|org|directory|hr)/.test(s)) return "contacts"
  if (/(mail|email|inbox|newsletter)/.test(s)) return "mail"
  if (/(feishu|lark|slack|chat|message|whatsapp|notify)/.test(s)) return "chat"
  if (/(ppt|pptx|slide|deck|present)/.test(s)) return "slides"
  if (/(sheet|xlsx|csv|excel|table|base|sql|data|chart|metric|bi|finance)/.test(s)) return "table"
  if (/(doc|docx|pdf|word|wiki|note|markdown|write|report|summary|brief|digest)/.test(s)) return "doc"
  if (/(git|github|pr|code|dev|deploy|ci|bug|issue|test|api|script|python)/.test(s)) return "code"
  if (/(calendar|schedule|meeting|remind|task|todo|linear|jira)/.test(s)) return "calendar"
  if (/(search|web|crawl|scrape|research|news|url|browser)/.test(s)) return "web"
  if (/(image|design|figma|video|audio|voice|media|brand)/.test(s)) return "media"
  if (section === "mine") return "personal"
  if (section === "team") return "team"
  return "default"
}
