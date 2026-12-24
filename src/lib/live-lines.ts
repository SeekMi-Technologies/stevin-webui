// The lines of a live call's record, built from core's transcript events.
// at: when the line began (its place in the record); seen: when it last changed (the one being said now).
export type Line = {
  key: string; who: "you" | "stevin" | "note"; text: string; at: number; seen?: number
  // A caller line: the id core says it under, and whether pieces may still be added to it.
  utter?: string; open?: boolean
  // Where its first and last words sit in the call's audio, in samples.
  from?: number; to?: number
  // The end of the caller line before it, which reached us once Stevin was already answering.
  tail?: boolean
}
export type Placed = { at?: number; end?: number }

const RATE = 24000
const CAPTION_PAUSE_MS = 1200
const PAUSE = (CAPTION_PAUSE_MS / 1000) * RATE
// Core places the caller's words up to this much later than they were said (CALLER_STAMP_LAG_S).
const STAMP_LAG = 0.5 * RATE
// The caller's words this close together are one stretch of speech, as in core (CALLER_GAP_S).
const STRETCH_GAP = 1.5 * RATE
// Stevin's words come with only the start of each, spaced this far apart at the closest.
const WORD = 0.2 * RATE
// Words with no more than this between them are said without stopping.
const UNBROKEN = 0.5 * RATE

// The caller line that Stevin's latest reply answers, when words placed at `at` are the end of it.
// The transcriber can deliver them after the reply has begun; core's saved record reads them the same way.
function answeredBy(lines: Line[], at: number | undefined): Line | undefined {
  if (at === undefined) return undefined
  const i = lines.findLastIndex((l) => l.who === "stevin")
  const reply = lines[i]
  const asked = lines.slice(0, Math.max(i, 0)).findLast((l) => l.who !== "note")
  if (reply?.from === undefined || asked?.who !== "you") return undefined
  const before = at < reply.from + STAMP_LAG
  const runsOn = asked.to !== undefined && at - asked.to <= STRETCH_GAP && at < (reply.to ?? reply.from) + WORD + STAMP_LAG
  return before || runsOn ? asked : undefined
}

// Caller lines arrive as an open, partial pieces, a final text or a drop; Stevin's as pieces
// of one reply under one id.
export function addTranscript(all: Line[], kind: string, id: string, text: string, { at, end }: Placed = {}, now = Date.now()): Line[] {
  if (kind === "caller_open") return all
  if (kind.startsWith("caller") && id) {
    // One caller id can carry several things you said, Stevin answering in between: a pause
    // in the pieces starts a new line here (as core's own console does), so each sits in
    // the record where it was said. The final text then fills only what is still open.
    const mine = all.filter((l) => l.utter === id)
    if (kind === "caller_drop") return all.filter((l) => l.utter !== id)
    const cur = mine.find((l) => l.open)
    const others = all.filter((l) => l !== cur)
    if (kind === "caller_partial") {
      const paused = cur && (at !== undefined && cur.to !== undefined ? at - cur.to > PAUSE : now - (cur.seen ?? cur.at) > CAPTION_PAUSE_MS)
      const to = end ?? at
      const asked = answeredBy(all, at)
      // Words placed after a reply to this line are a new request, unless said in one breath with it.
      const reply = all.findLast((l) => l.who === "stevin")
      const replied = cur && at !== undefined && reply?.from !== undefined && all.indexOf(cur) < all.indexOf(reply) && asked !== cur
        && (cur.to === undefined || at - cur.to > UNBROKEN)
      if (cur && !(cur.text.trim() && (paused || replied))) return all.map((l) => l === cur ? { ...l, text: l.text + text, seen: now, to: to ?? l.to } : l)
      if (!text.trim()) return all
      const line: Line = { key: `you:${id}:${mine.length}`, who: "you", text, at: asked?.at ?? now, seen: now, utter: id, open: true, from: at, to, tail: Boolean(asked) }
      const closed = (l: Line) => l === cur ? { ...l, open: false } : l
      return asked ? all.flatMap((l) => l === asked ? [closed(l), line] : [closed(l)]) : [...all.map(closed), line]
    }
    const said = mine.filter((l) => !l.open).map((l) => l.text).join("")
    const closed = (l: Line) => ({ ...l, open: false })
    if (!text.trim()) return others.map((l) => l.utter === id ? closed(l) : l)
    if (said && text.startsWith(said)) {
      const rest = text.slice(said.length)
      if (!rest.trim()) return others.map((l) => l.utter === id ? closed(l) : l)
      return cur ? all.map((l) => l === cur ? { ...l, text: rest, seen: now, open: false } : l.utter === id ? closed(l) : l)
        : [...all.map((l) => l.utter === id ? closed(l) : l), { key: `you:${id}:${mine.length}`, who: "you", text: rest, at: now, seen: now, utter: id, open: false }]
    }
    // The final wording differs from what was shown: one line with the whole of it.
    const first = mine[0]
    if (!first) return [...all, { key: `you:${id}:0`, who: "you", text, at: now, seen: now, utter: id, open: false }]
    return all.filter((l) => l.utter !== id || l === first).map((l) => l === first ? { ...l, text, seen: now, open: false } : l)
  }
  const who = kind === "assistant" ? "stevin" : kind.startsWith("caller") ? "you" : "note"
  const key = who === "note" ? `note:${all.length}` : `${who}:${id || all.length}`
  const i = all.findIndex((l) => l.key === key)
  if (i < 0) return text.trim() ? [...all, { key, who, text, at: now, seen: now, from: at, to: at }] : all
  const prev = all[i]
  const next = kind === "caller" ? text : prev.text + text
  return [...all.slice(0, i), { ...prev, text: next, seen: now, to: at ?? prev.to }, ...all.slice(i + 1)]
}

// The lines as they are read: a tail continues the caller line it ends.
export function readLines(all: Line[]): Line[] {
  return all.reduce<Line[]>((out, l) => {
    const prev = out.at(-1)
    if (!l.tail || prev?.who !== "you") return [...out, l]
    return [...out.slice(0, -1), { ...prev, text: prev.text + l.text, seen: Math.max(prev.seen ?? prev.at, l.seen ?? l.at) }]
  }, [])
}
