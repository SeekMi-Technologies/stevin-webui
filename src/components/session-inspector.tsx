// The panel beside a conversation: progress, files, links and tools.
import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { ArrowUpRight, BookOpen, Globe, Lock, Paperclip, Search, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { When } from "@/components/when"
import { STATUS_LABEL } from "@/lib/domain-labels"
import { tr } from "@/i18n"
import { api } from "@/lib/api"
import { pathOf } from "@/lib/router"
import { toTask, type CoreTaskDetail } from "@/lib/tasks"
import { buildSessionInspector, sessionChannelLabel, sessionKindLabel, type SessionChannel, type SessionKind, type SessionMessage } from "@/lib/sessions"
import { dayTime } from "@/lib/time"
import { cn } from "@/lib/utils"
import { SessionChannelIcon } from "@/components/session-elements"

const INSPECTOR_URL_RE = /https?:\/\/[^\s<>()[\]"'`]+/g

function extractTaskIdFromSession(sessionId: string, kind: SessionKind): string | null {
  if (kind !== "task") return null
  const match = sessionId.match(/(?:^|:)task:([^:]+)$/)
  return match?.[1] ?? null
}

function extractSessionLinks(messages: SessionMessage[]): Array<{ url: string; host: string; label: string }> {
  const seen = new Set<string>()
  const out: Array<{ url: string; host: string; label: string }> = []
  for (const m of messages) {
    if (m.sources) {
      for (const s of m.sources) {
        if (!s.url || seen.has(s.url)) continue
        seen.add(s.url)
        out.push({ url: s.url, host: s.domain || s.url, label: s.title || s.domain || s.url })
      }
    }
    const matches = m.text.match(INSPECTOR_URL_RE) ?? []
    for (const raw of matches) {
      const url = raw.replace(/[.,;:!?)\]}]+$/, "")
      if (!url || seen.has(url)) continue
      seen.add(url)
      try {
        const parsed = new URL(url)
        const path = parsed.pathname === "/" ? "" : parsed.pathname
        out.push({
          url,
          host: parsed.hostname.replace(/^www\./, ""),
          label: `${parsed.hostname.replace(/^www\./, "")}${path}`,
        })
      } catch {
        // skip invalid URLs
      }
    }
  }
  return out.slice(0, 12)
}

function summarizeOutlinePrompt(text: string): string {
  const cleaned = text
    .replace(/^##\s*Voice conversation context[\s\S]*?(?:\n\s*\n|$)/i, "")
    .replace(/^Title:\s*/i, "")
    .replace(/^#+\s*/gm, "")
    .replace(/\s+/g, " ")
    .trim()
  return cleaned || text.replace(/\s+/g, " ").trim()
}

export function SessionInspectorPanel({
  sessionId,
  kind,
  channel,
  live = true,
  messageCount,
  firstAt,
  lastAt,
  messages,
  activeMessageId,
  onJumpToMessage,
  onClose,
}: {
  sessionId: string
  kind: SessionKind
  channel: SessionChannel
  live?: boolean
  messageCount: number
  firstAt?: string | null
  lastAt?: string | null
  messages: SessionMessage[]
  activeMessageId?: number | null
  onJumpToMessage?: (id: number) => void
  onClose?: () => void
}) {
  const [outlineQuery, setOutlineQuery] = React.useState("")

  const info = React.useMemo(
    () => buildSessionInspector(sessionId, messages),
    [sessionId, messages]
  )

  const taskId = React.useMemo(
    () => extractTaskIdFromSession(sessionId, kind),
    [sessionId, kind]
  )

  const taskDetailQuery = useQuery({
    queryKey: ["tasks", "detail", taskId],
    queryFn: () => api<CoreTaskDetail>(`/api/tasks/${encodeURIComponent(taskId!)}`),
    enabled: live && !!taskId,
    retry: false,
    staleTime: 30_000,
  })
  const linkedTask = taskDetailQuery.data ? toTask(taskDetailQuery.data) : null

  const outlineItems = React.useMemo(() => {
    const list: Array<{ id: number; index: number; prompt: string; time: string }> = []
    let turn = 0
    for (const m of messages) {
      if (m.role !== "user") continue
      turn += 1
      const compact = summarizeOutlinePrompt(m.text)
      if (!compact) continue
      const t = m.created ? dayTime(m.created)?.time ?? "" : ""
      list.push({ id: m.id, index: turn, prompt: compact, time: t })
    }
    return list
  }, [messages])

  const filteredOutline = React.useMemo(() => {
    const q = outlineQuery.trim().toLowerCase()
    if (!q) return outlineItems
    return outlineItems.filter((item) => item.prompt.toLowerCase().includes(q))
  }, [outlineItems, outlineQuery])

  const participants = React.useMemo(() => {
    const set = new Set<string>()
    for (const m of messages) {
      if (m.speaker && m.speaker.trim()) set.add(m.speaker.trim())
    }
    return Array.from(set)
  }, [messages])

  const links = React.useMemo(() => extractSessionLinks(messages), [messages])

  const hasUsageItems =
    info.artifacts.length > 0 || info.tools.length > 0 || info.skills.length > 0

  return (
    <aside className="hidden w-72 shrink-0 flex-col overflow-y-auto border-l bg-background px-5 py-4 lg:flex">
      {/* 1. Session overview & actions */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-foreground">
            {tr("会话信息")}
          </span>
          {onClose && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={tr("关闭详情")}
              onClick={onClose}
              className="-mr-1.5 size-6 rounded-md text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" />
            </Button>
          )}
        </div>

        <div className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-xs">
          <span className="shrink-0 whitespace-nowrap text-muted-foreground">
            {tr("类型|对话")}
          </span>
          <span className="inline-flex min-w-0 items-center justify-end gap-1 truncate text-right text-foreground">
            <span className="truncate">{sessionKindLabel(kind)}</span>
            <span className="text-muted-foreground">·</span>
            <SessionChannelIcon channel={channel} className="size-3.5 shrink-0" />
            <span className="truncate">{sessionChannelLabel(channel)}</span>
          </span>

          <span className="shrink-0 whitespace-nowrap text-muted-foreground">
            {tr("消息数")}
          </span>
          <span className="text-right text-foreground tabular-nums">
            {tr("{0} 条", [messageCount])}
          </span>

          {firstAt && (
            <>
              <span className="shrink-0 whitespace-nowrap text-muted-foreground">
                {tr("开始时间")}
              </span>
              <When
                value={firstAt}
                exact
                className="text-right text-foreground tabular-nums"
              />
            </>
          )}

          {lastAt && (
            <>
              <span className="shrink-0 whitespace-nowrap text-muted-foreground">
                {tr("最近活跃")}
              </span>
              <When
                value={lastAt}
                exact
                className="text-right text-foreground tabular-nums"
              />
            </>
          )}

          <span className="shrink-0 whitespace-nowrap text-muted-foreground">
            {tr("可见范围")}
          </span>
          <span className="inline-flex items-center justify-end gap-1 whitespace-nowrap text-foreground">
            <Lock className="size-3 shrink-0 text-muted-foreground" />
            <span>{tr("仅本人可见")}</span>
          </span>

          {taskId && (
            <>
              <span className="shrink-0 whitespace-nowrap text-muted-foreground">
                {tr("关联任务")}
              </span>
              <a
                href={pathOf(`activity/${encodeURIComponent(taskId)}`)}
                className="inline-flex items-center justify-end gap-1 text-right text-foreground underline-offset-4 hover:underline"
              >
                <span>
                  {linkedTask ? STATUS_LABEL[linkedTask.status] : tr("查看任务")}
                </span>
                <ArrowUpRight className="size-3 shrink-0 text-muted-foreground" />
              </a>
            </>
          )}
        </div>
      </div>

      {/* 2. Conversation outline quick jump list */}
      {outlineItems.length > 0 && (
        <div className="mt-5 flex flex-col gap-2 border-t pt-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-foreground">
              {tr("对话目录")}
            </span>
            <span className="text-[11px] text-muted-foreground tabular-nums">
              {outlineItems.length}
            </span>
          </div>

          {outlineItems.length >= 5 && (
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2 size-3 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={outlineQuery}
                onChange={(e) => setOutlineQuery(e.target.value)}
                placeholder={tr("筛选提问…")}
                aria-label={tr("筛选提问…")}
                className="h-7 w-full rounded-lg border border-border/80 bg-transparent pr-2 pl-6.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-ring/60 focus:outline-none"
              />
            </div>
          )}

          <div className="flex max-h-80 flex-col gap-1 overflow-y-auto">
            {filteredOutline.length === 0 ? (
              <p className="px-2 py-1.5 text-xs text-muted-foreground">
                {tr("无匹配")}
              </p>
            ) : (
              filteredOutline.map((item) => {
                const active = activeMessageId === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onJumpToMessage?.(item.id)}
                    className={cn(
                      "flex w-full items-start gap-1.5 rounded-md px-2 py-1 text-left text-xs transition-colors",
                      active
                        ? "bg-muted/70 text-foreground/85"
                        : "text-muted-foreground hover:bg-muted/50 hover:text-foreground/85"
                    )}
                  >
                    <span className="shrink-0 text-xs text-muted-foreground/75 tabular-nums">
                      {item.index}.
                    </span>
                    <span className="line-clamp-2 min-w-0 flex-1 leading-relaxed">
                      {item.prompt}
                    </span>
                    {item.time && (
                      <span className="shrink-0 text-xs text-muted-foreground/70 tabular-nums">
                        {item.time}
                      </span>
                    )}
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}

      {/* 3. Real extracted context: participants, links, artifacts/tools/skills (only when present) */}
      {participants.length > 0 && (
        <div className="mt-5 flex flex-col gap-2 border-t pt-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-foreground">
              {tr("参与成员")}
            </span>
            <span className="text-[11px] text-muted-foreground tabular-nums">
              {participants.length}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {participants.map((person) => (
              <span
                key={person}
                className="rounded-md bg-muted/70 px-2 py-0.5 text-xs text-foreground/85"
              >
                {person}
              </span>
            ))}
          </div>
        </div>
      )}

      {links.length > 0 && (
        <div className="mt-5 flex flex-col gap-2 border-t pt-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-foreground">
              {tr("相关链接")}
            </span>
            <span className="text-[11px] text-muted-foreground tabular-nums">
              {links.length}
            </span>
          </div>
          <div className="flex flex-col gap-1">
            {links.map((link) => (
              <a
                key={link.url}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                title={link.url}
                className="group flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground/85"
              >
                <Globe className="size-3 shrink-0 opacity-70" />
                <span className="min-w-0 flex-1 truncate">{link.label}</span>
                <ArrowUpRight className="size-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-70" />
              </a>
            ))}
          </div>
        </div>
      )}

      {hasUsageItems && (
        <div className="mt-5 flex flex-col gap-3 border-t pt-4 text-xs">
          <div className="text-xs font-medium text-foreground">
            {tr("本会话使用")}
          </div>

          {info.artifacts.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-muted-foreground">
                  <Paperclip className="size-3.5 shrink-0" />
                  <span>{tr("文档")}</span>
                </span>
                <span className="shrink-0 text-muted-foreground tabular-nums">
                  {info.artifacts.length}
                </span>
              </div>
              <div className="flex flex-col gap-1">
                {info.artifacts.map((art, idx) => (
                  <div
                    key={`${art.title}-${idx}`}
                    title={art.title}
                    className="truncate rounded-md bg-muted/60 px-2 py-1 font-medium text-foreground"
                  >
                    {art.title}
                  </div>
                ))}
              </div>
            </div>
          )}

          {info.tools.length > 0 && (
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-muted-foreground">
                <Globe className="size-3.5 shrink-0" />
                <span>{tr("工具调用")}</span>
              </span>
              <span className="shrink-0 font-medium text-foreground tabular-nums">
                {tr("{0} 项", [info.tools.length])}
              </span>
            </div>
          )}

          {info.skills.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-muted-foreground">
                <BookOpen className="size-3.5 shrink-0" />
                <span>{tr("技能")}</span>
              </span>
              <div className="flex flex-wrap gap-1.5">
                {info.skills.map((skill) => (
                  <span
                    key={skill}
                    className="rounded-md bg-muted/70 px-1.5 py-0.5 font-mono text-[11px] text-foreground/80"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </aside>
  )
}
