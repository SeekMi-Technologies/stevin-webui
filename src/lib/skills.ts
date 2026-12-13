// Core's skills (console/routers/skills.py): GET /api/skills (team, mine, and for an
// administrator everyone else's personal ones), GET /api/skills/{publisher}/{name}, and the
// writes: create, edit (a new revision), enable, roll back, publish, unpin, delete, sync.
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
