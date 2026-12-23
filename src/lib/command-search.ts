// The ⌘K palette's logic with no React in it (scripts/command-search.test.mjs runs it):
// which keypress opens it, how typed text matches a row, and where core's search results
// (GET /api/search, core console/routers/search.py) lead.

export type SearchGroups = {
  tasks?: { id: string; title: string; status: string }[]
  sessions?: { session_id: string; message_id: number; role: string; snippet: string; created?: string | null }[]
  automations?: { id: string; title: string }[]
  library?: { id: string; kind: string; title: string; filename: string; person_name: string }[]
  people?: { id: string; name: string; role: string; email?: string }[]
  skills?: { name: string; publisher: string; blurb: string; personal: boolean }[]
  mcps?: { resource_id: string; title: string }[]
}
export type SearchResponse = { q: string; groups: SearchGroups }
export type SearchKind = keyof SearchGroups

// One result row: `route` (+ `search`) is where Enter goes.
export type Found = { key: string; kind: SearchKind; label: string; hint?: string; route: string; search?: string }

export const SEARCH_KINDS: SearchKind[] = ["tasks", "sessions", "automations", "library", "people", "skills", "mcps"]

type Keys = { key: string; metaKey: boolean; ctrlKey: boolean; altKey: boolean; shiftKey: boolean }

// ⌘K / Ctrl+K. While the palette is closed a field keeps the keypress (Ctrl+K is "kill
// line" in a text field); while it is open the same keys close it from its own input.
export function isPaletteShortcut(e: Keys, typing: boolean, open: boolean): boolean {
  if (e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return false
  return open || !typing
}

// Every whitespace-separated word of the query is somewhere in the row's text, any case.
export function matches(query: string, ...fields: (string | null | undefined)[]): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const text = fields.filter(Boolean).join("\n").toLowerCase()
  return words.every((word) => text.includes(word))
}

export function foundRows(groups: SearchGroups): Found[] {
  const rows: Found[] = []
  for (const t of groups.tasks ?? []) rows.push({ key: `tasks:${t.id}`, kind: "tasks", label: t.title, hint: `#${t.id}`, route: `activity/${encodeURIComponent(t.id)}` })
  for (const s of groups.sessions ?? []) rows.push({ key: `sessions:${s.session_id}:${s.message_id}`, kind: "sessions", label: s.snippet, route: `sessions/${encodeURIComponent(s.session_id)}`, search: `?msg=${s.message_id}` })
  for (const a of groups.automations ?? []) rows.push({ key: `automations:${a.id}`, kind: "automations", label: a.title, route: `automations/${encodeURIComponent(a.id)}` })
  for (const l of groups.library ?? []) rows.push({ key: `library:${l.id}`, kind: "library", label: l.title || l.filename || l.id, hint: l.person_name || undefined, route: `library/${encodeURIComponent(l.id)}` })
  for (const p of groups.people ?? []) rows.push({ key: `people:${p.id}`, kind: "people", label: p.name, hint: p.email || undefined, route: "people", search: `?q=${encodeURIComponent(p.email || p.name)}` })
  for (const k of groups.skills ?? []) rows.push({ key: `skills:${k.publisher}/${k.name}`, kind: "skills", label: k.name, hint: k.blurb || undefined, route: `skills/${k.publisher}/${encodeURIComponent(k.name)}` })
  for (const m of groups.mcps ?? []) rows.push({ key: `mcps:${m.resource_id}`, kind: "mcps", label: m.title || m.resource_id, route: `mcps/${m.resource_id}` })
  return rows
}

// Core's rows after the ones the browser already had: a record found both ways lists once.
export function mergeFound(local: Found[], remote: Found[]): Found[] {
  const seen = new Set(local.map((row) => row.route + (row.search ?? "")))
  return [...local, ...remote.filter((row) => !seen.has(row.route + (row.search ?? "")))]
}
