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
