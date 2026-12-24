// Sessions API client (Hidden_Layer_Internal PR #1171 / OLA-89) and matching demo data.
// Three JSON routes over `session_transcript`, scoped to the signed-in person's own history:
//   GET /api/sessions?before_id&limit
//   GET /api/sessions/{session_id}/messages?before_id&limit
//   GET /api/sessions/search?q&since&limit

import { useQuery } from "@tanstack/react-query"
import { DEMO_PROGRESS, buildDemoSessions, demoReply, type DemoSessionRecord } from "@/demo"
import { api } from "@/lib/api"
import { tr } from "@/i18n"

export type SessionKind = "dm" | "group" | "task" | "other"

export type SessionSummary = {
  session_id: string
  kind: SessionKind
  title: string
  first_at: string | null
  last_at: string | null
  message_count: number
}

export type SessionListResponse = {
  sessions: SessionSummary[]
  next_before_id: number | null
}

export type SessionReasoning = {
  durationSec: number
  text: string
  streaming?: boolean
}

export type SessionToolStep = {
  label: string
  detail?: string
  icon?: "search" | "doc" | "code" | "globe" | "tool"
  status?: "done" | "running" | "error"
  duration?: string
}

export type SessionSteps = {
  summary: string
  running?: boolean
  items: SessionToolStep[]
}

export type SessionArtifact = {
  title: string
  subtitle: string
  kind?: "doc" | "sheet" | "code"
  preview?: string
}

export type SessionSource = {
  label: string
  title: string
  domain: string
  url: string
}

export type SessionSuggestion = {
  label: string
  prompt: string
  icon?: "sheet" | "doc" | "mail" | "task"
}

export type SessionMessage = {
  id: number
  role: "user" | "assistant" | string
  speaker: string | null
  text: string
  truncated: boolean
  created: string | null
  reasoning?: SessionReasoning
  steps?: SessionSteps
  artifact?: SessionArtifact
  sources?: SessionSource[]
  suggestions?: SessionSuggestion[]
  streaming?: boolean
}

export type SessionMessagesResponse = {
  session_id: string
  messages: SessionMessage[]
  earlier_before_id: number | null
  later_after_id?: number | null
  /** Present on an `around_id` read: false means the page is the newest one instead. */
  around_found?: boolean
}

export type SessionMessagesCursor =
  | { beforeId: number }
  | { afterId: number }
  | { aroundId: number }

export function sessionMessagesQuery(
  cursor: number | SessionMessagesCursor | null | undefined,
  limit: number,
): string {
  const params = new URLSearchParams()
  params.set("limit", String(limit))
  if (typeof cursor === "number") params.set("before_id", String(cursor))
  else if (cursor && "beforeId" in cursor) params.set("before_id", String(cursor.beforeId))
  else if (cursor && "afterId" in cursor) params.set("after_id", String(cursor.afterId))
  else if (cursor && "aroundId" in cursor) params.set("around_id", String(cursor.aroundId))
  return params.toString()
}

export type SessionSearchHit = {
  session_id: string
  message_id: number
  role: "user" | "assistant" | string
  speaker: string | null
  snippet: string
  created: string | null
  matched: number
}

export type SessionSearchResponse = {
  hits: SessionSearchHit[]
}

export type SessionChannel = "slack" | "feishu" | "whatsapp" | "web" | "voice" | "phone" | "other"

// A browser Live call owns one session: dm:{tenant}:web:{person}:WEB{32 hex}.
const LIVE_CALL_SID = /^web[0-9a-f]{32}$/

export function parseSessionChannel(sessionId: string): SessionChannel {
  const parts = sessionId.toLowerCase().split(":")
  if (LIVE_CALL_SID.test(parts[parts.length - 1] ?? "")) return "voice"
  for (const part of parts) {
    if (part === "slack") return "slack"
    if (part === "feishu" || part === "lark") return "feishu"
    if (part === "whatsapp" || part === "wa") return "whatsapp"
    if (part === "web" || part === "live" || part === "console") return "web"
    if (part === "phone" || part === "voice" || part === "twilio") return "phone"
  }
  return "other"
}

/** Spoken sessions: a browser Live call or a phone call. */
export function isVoiceChannel(channel: SessionChannel): boolean {
  return channel === "voice" || channel === "phone"
}

export function sessionKindLabel(kind: SessionKind): string {
  switch (kind) {
    case "dm":
      return tr("私聊")
    case "group":
      return tr("群聊|对话")
    case "task":
      return tr("任务|对话")
    default:
      return tr("其他")
  }
}

export function sessionChannelLabel(channel: SessionChannel): string {
  switch (channel) {
    case "slack":
      return "Slack"
    case "feishu":
      return tr("飞书")
    case "whatsapp":
      return "WhatsApp"
    case "web":
      return tr("网页")
    case "voice":
      return tr("语音")
    case "phone":
      return tr("电话")
    default:
      return tr("对话|渠道")
  }
}

// --- Live API calls ---

export function fetchSessions(beforeId?: number | null, limit = 20): Promise<SessionListResponse> {
  const params = new URLSearchParams()
  params.set("limit", String(limit))
  if (beforeId != null) params.set("before_id", String(beforeId))
  return api<SessionListResponse>(`/api/sessions?${params.toString()}`)
}

export function fetchSessionMessages(
  sessionId: string,
  cursor?: number | SessionMessagesCursor | null,
  limit = 50,
): Promise<SessionMessagesResponse> {
  return api<SessionMessagesResponse>(
    `/api/sessions/${encodeURIComponent(sessionId)}/messages?${sessionMessagesQuery(cursor, limit)}`,
  )
}

export function searchSessions(
  q: string,
  since?: string | null,
  limit = 20,
): Promise<SessionSearchResponse> {
  const params = new URLSearchParams()
  params.set("q", q)
  params.set("limit", String(limit))
  if (since) params.set("since", since)
  return api<SessionSearchResponse>(`/api/sessions/search?${params.toString()}`)
}

// --- Demo data (mirrors the exact API response shapes, cursor paging, and search ranking) ---

let cachedDemo: DemoSessionRecord[] | null = null
let demoVersion = 0
const demoListeners = new Set<() => void>()

function demoRecords(): DemoSessionRecord[] {
  if (!cachedDemo) cachedDemo = buildDemoSessions()
  return cachedDemo
}

export function subscribeDemoSessions(listener: () => void): () => void {
  demoListeners.add(listener)
  return () => demoListeners.delete(listener)
}

export function getDemoSessionsVersion(): number {
  return demoVersion
}

const pinnedSessions = new Set<string>()
const archivedSessions = new Set<string>()
const titleOverrides = new Map<string, string>()

function notifyDemo() {
  demoVersion += 1
  for (const fn of demoListeners) fn()
}

export function isSessionPinned(sessionId: string): boolean {
  return pinnedSessions.has(sessionId)
}

export function isSessionArchived(sessionId: string): boolean {
  return archivedSessions.has(sessionId)
}

export function readableSessionTitle(raw: string): string {
  const text = raw
    .trim()
    .replace(/`([^`]*)`/g, "$1")
    .replace(/^#{1,6}\s*/, "")
    .replace(/\*\*|__/g, "")
    .replace(/\s+/g, " ")
    .trim()
  if (/^\[Background task execution\]/i.test(text)) {
    const named = text.match(/task #\w+ \("([\s\S]+?)("\)|$)/)
    const name = named?.[1]?.trim()
    return name ? `${name}${named?.[2] ? "" : "…"}` : tr("后台任务")
  }
  if (/^Voice conversation context/i.test(text)) return tr("语音通话")
  return text
}

export function getSessionTitle(sessionId: string, fallback: string): string {
  return titleOverrides.get(sessionId) ?? readableSessionTitle(fallback)
}

// Core cuts a session title short, so a background task's full name comes from the task itself.
export function useSessionTitle(sessionId: string, fallback: string): string {
  const taskId = /^\[Background task execution\]/i.test(fallback.trim()) ? sessionId.match(/:task:([\w-]+)$/)?.[1] : undefined
  const task = useQuery({
    queryKey: ["tasks", "detail", taskId],
    queryFn: () => api<{ title?: string }>(`/api/tasks/${encodeURIComponent(taskId!)}`),
    enabled: !!taskId,
    staleTime: 5 * 60_000,
    retry: false,
  })
  return getSessionTitle(sessionId, task.data?.title?.trim() || fallback)
}

export function togglePinSession(sessionId: string): boolean {
  const next = !pinnedSessions.has(sessionId)
  if (next) pinnedSessions.add(sessionId)
  else pinnedSessions.delete(sessionId)
  notifyDemo()
  return next
}

export function toggleArchiveSession(sessionId: string): boolean {
  const next = !archivedSessions.has(sessionId)
  if (next) archivedSessions.add(sessionId)
  else archivedSessions.delete(sessionId)
  notifyDemo()
  return next
}

export function renameDemoSession(sessionId: string, nextTitle: string): boolean {
  const trimmed = nextTitle.trim()
  if (!trimmed) return false
  titleOverrides.set(sessionId, trimmed)
  const rec = demoRecords().find((r) => r.summary.session_id === sessionId)
  if (rec) {
    rec.summary = { ...rec.summary, title: trimmed }
  }
  notifyDemo()
  return true
}

export function deleteDemoSession(sessionId: string): boolean {
  const records = demoRecords()
  const idx = records.findIndex((r) => r.summary.session_id === sessionId)
  if (idx < 0) return false
  records.splice(idx, 1)
  pinnedSessions.delete(sessionId)
  archivedSessions.delete(sessionId)
  titleOverrides.delete(sessionId)
  notifyDemo()
  return true
}

export type SessionProgressItem = {
  label: string
  status: "done" | "active" | "pending"
}

export function buildSessionInspector(
  sessionId: string,
  messages: SessionMessage[],
): {
  progress: SessionProgressItem[]
  artifacts: SessionArtifact[]
  tools: string[]
  skills: string[]
} {
  const artifacts: SessionArtifact[] = []
  const tools = new Set<string>()
  for (const m of messages) {
    if (m.artifact) artifacts.push(m.artifact)
    if (m.steps) {
      for (const item of m.steps.items) {
        tools.add(item.label.split("·")[0].trim())
      }
    }
  }

  return {
    progress: DEMO_PROGRESS[sessionId]?.progress ?? [],
    artifacts,
    tools: Array.from(tools),
    skills: DEMO_PROGRESS[sessionId]?.skills ?? [],
  }
}

export function appendDemoMessage(
  sessionId: string,
  msg: Omit<SessionMessage, "id">,
): SessionMessage | null {
  const records = demoRecords()
  const idx = records.findIndex((r) => r.summary.session_id === sessionId)
  if (idx < 0) return null
  const maxId = records.reduce((m, r) => Math.max(m, r.last_id), 1000)
  const createdMsg: SessionMessage = { ...msg, id: maxId + 1 }
  const rec = records[idx]
  rec.messages = [...rec.messages, createdMsg]
  rec.last_id = createdMsg.id
  rec.summary = {
    ...rec.summary,
    last_at: createdMsg.created ?? new Date().toISOString(),
    message_count: rec.messages.length,
  }
  if (idx > 0) {
    records.splice(idx, 1)
    records.unshift(rec)
  }
  demoVersion += 1
  for (const fn of demoListeners) fn()
  return createdMsg
}

export function createDemoSession(prompt: string): SessionSummary {
  const records = demoRecords()
  const maxId = records.reduce((m, r) => Math.max(m, r.last_id), 1000)
  const now = new Date().toISOString()
  const sessionId = `dm:kuei:web:new_${Date.now()}`
  const messages = demoReply(prompt, maxId + 1, now)
  const summary: SessionSummary = {
    session_id: sessionId,
    kind: "dm",
    title: prompt.trim().slice(0, 120),
    first_at: now,
    last_at: now,
    message_count: messages.length,
  }
  records.unshift({ summary, last_id: maxId + 2, messages })
  demoVersion += 1
  for (const fn of demoListeners) fn()
  return summary
}

export function demoListSessions(beforeId?: number | null, limit = 8): SessionListResponse {
  const all = demoRecords()
  const filtered = beforeId != null ? all.filter((r) => r.last_id < beforeId) : all
  const slice = filtered.slice(0, limit)
  return {
    sessions: slice.map((r) => r.summary),
    next_before_id: slice.length === limit && filtered.length > limit ? slice[slice.length - 1].last_id : null,
  }
}

export function demoSessionSummary(sessionId: string): SessionSummary | undefined {
  return demoRecords().find((r) => r.summary.session_id === sessionId)?.summary
}

export function demoSessionMessages(
  sessionId: string,
  beforeId?: number | null,
  limit = 4,
  aroundId?: number | null,
): SessionMessagesResponse | null {
  const rec = demoRecords().find((r) => r.summary.session_id === sessionId)
  if (!rec) return null
  if (aroundId != null) {
    // Demo sessions are short: open from a little before the target through the newest.
    const at = rec.messages.findIndex((m) => m.id === aroundId)
    if (at >= 0) {
      const page = rec.messages.slice(Math.max(0, at - Math.floor(limit / 2)))
      return {
        session_id: sessionId,
        messages: page,
        earlier_before_id: page[0].id !== rec.messages[0].id ? page[0].id : null,
        later_after_id: null,
        around_found: true,
      }
    }
  }
  const eligible = beforeId != null ? rec.messages.filter((m) => m.id < beforeId) : rec.messages
  const page = eligible.slice(-limit)
  const hasEarlier = eligible.length > page.length
  return {
    session_id: sessionId,
    messages: page,
    earlier_before_id: hasEarlier && page.length > 0 ? page[0].id : null,
    ...(aroundId != null ? { around_found: false } : {}),
  }
}

const SNIPPET_CHARS = 180
function makeSnippet(text: string, terms: string[]): string {
  const low = text.toLowerCase()
  let at = -1
  for (const term of terms) {
    const idx = low.indexOf(term.toLowerCase())
    if (idx >= 0 && (at < 0 || idx < at)) at = idx
  }
  const start = Math.max(0, (at < 0 ? 0 : at) - Math.floor(SNIPPET_CHARS / 3))
  const cut = text.slice(start, start + SNIPPET_CHARS)
  return (start > 0 ? "…" : "") + cut + (start + SNIPPET_CHARS < text.length ? "…" : "")
}

export function demoSearchSessions(q: string, since?: string | null, limit = 20): SessionSearchResponse {
  const terms = q.trim().split(/\s+/).filter(Boolean).slice(0, 8)
  if (!terms.length) return { hits: [] }
  const sinceMs = since ? Date.parse(since) : null
  const hits: SessionSearchHit[] = []
  for (const rec of demoRecords()) {
    for (const m of rec.messages) {
      if (sinceMs && m.created && Date.parse(m.created) < sinceMs) continue
      const low = m.text.toLowerCase()
      const matched = terms.reduce((n, term) => (low.includes(term.toLowerCase()) ? n + 1 : n), 0)
      if (matched > 0) {
        hits.push({
          session_id: rec.summary.session_id,
          message_id: m.id,
          role: m.role,
          speaker: m.speaker,
          snippet: makeSnippet(m.text, terms),
          created: m.created,
          matched,
        })
      }
    }
  }
  hits.sort((a, b) => b.matched - a.matched || b.message_id - a.message_id)
  return { hits: hits.slice(0, limit) }
}
