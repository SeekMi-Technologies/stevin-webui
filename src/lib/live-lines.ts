// The lines of a live call's record, built from core's transcript events. Core decides which
// of the caller's words are one turn (its bridge's _parted) and writes the saved record the same
// way: here an id is a line, and one that `continues` another is more of that line.
// at: when the line began (its place in the record); seen: when it last changed (the one being said now).
export type Line = {
  key: string; who: "you" | "stevin" | "note"; text: string; at: number; seen?: number
  // A caller line: what was said under each of the ids it is made of, in order.
  said?: { id: string; text: string; seen: number }[]
}

// Caller lines arrive as an open, partial pieces, a final text or a drop; Stevin's as pieces
// of one reply under one id.
export function addTranscript(all: Line[], kind: string, id: string, text: string, continues?: string, now = Date.now()): Line[] {
  if (kind === "caller_open") return all
  if (kind.startsWith("caller") && id) {
    const line = all.find((l) => l.said?.some((s) => s.id === id)) ?? all.find((l) => l.said?.some((s) => s.id === continues))
    if (!line) {
      return kind === "caller_drop" || !text.trim() ? all
        : [...all, { key: `you:${id}`, who: "you", text, at: now, seen: now, said: [{ id, text, seen: now }] }]
    }
    const before = line.said ?? []
    const mine = before.find((s) => s.id === id)
    const next = kind === "caller_partial" ? (mine?.text ?? "") + text : kind === "caller_drop" ? "" : text
    const part = { id, text: next, seen: next ? now : 0 }
    const said = mine ? before.map((s) => s === mine ? part : s) : [...before, part]
    const whole = said.map((s) => s.text).join("")
    return all.flatMap((l) => l !== line ? [l] : whole.trim() ? [{ ...l, said, text: whole, seen: Math.max(...said.map((s) => s.seen)) }] : [])
  }
  const who = kind === "assistant" ? "stevin" : kind.startsWith("caller") ? "you" : "note"
  const key = who === "note" ? `note:${all.length}` : `${who}:${id || all.length}`
  const i = all.findIndex((l) => l.key === key)
  if (i < 0) return text.trim() ? [...all, { key, who, text, at: now, seen: now }] : all
  const prev = all[i]
  return [...all.slice(0, i), { ...prev, text: kind === "caller" ? text : prev.text + text, seen: now }, ...all.slice(i + 1)]
}
