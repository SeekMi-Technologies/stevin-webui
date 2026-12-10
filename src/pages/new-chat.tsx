// "+ New" landing page: centered composer for starting a new conversation,
// aligned with Stevin's shadcn/ui design system and the sidebar Recents flow.

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { ArrowUp, AudioLines, ChevronDown, GitBranch, MessageCircle, Mic, Monitor, Zap } from "lucide-react"

import { StevinLogo } from "@/components/brand"
import {
  ChatModelSelector,
  ComposerAttachmentPills,
  ComposerAttachMenu,
  type ComposerAttachment,
} from "@/components/session-elements"
import { TaskDetailDialog } from "@/components/task-detail-dialog"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton, SkeletonGroup } from "@/components/ui/skeleton"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { STATUS_LABEL, tasks as seed, type Task } from "@/data"
import { tr } from "@/i18n"
import { api } from "@/lib/api"
import { navigate, pathOf } from "@/lib/router"
import { createDemoSession } from "@/lib/sessions"
import { ORIGIN_LABEL, toTask, type TaskPage } from "@/lib/tasks"
import { brief } from "@/lib/time"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"
import { useSession } from "@/session"

const RECENT_ACTIVITY_LIMIT = 8
const RECENT_ACTIVITY_OPEN_KEY = "stevin-recent-activity-open"
const SOURCE_ICON: Record<string, typeof Zap> = {
  [ORIGIN_LABEL.agent]: MessageCircle,
  [tr("飞书")]: MessageCircle,
  [tr("控制台")]: Monitor,
  [tr("自动化|来源")]: Zap,
  [tr("实时对话")]: Mic,
  [tr("GitHub")]: GitBranch,
}

function RecentActivitiesPreview({ onCopyPrompt }: { onCopyPrompt: (prompt: string) => void }) {
  const { live } = useSession()
  const [demoItems, setDemoItems] = React.useState<Task[]>(() => seed.slice(0, RECENT_ACTIVITY_LIMIT))
  const [openKey, setOpenKey] = React.useState<string | null>(null)
  const [expanded, setExpanded] = React.useState(() => {
    try { return localStorage.getItem(RECENT_ACTIVITY_OPEN_KEY) !== "0" } catch { return true }
  })
  const toggleExpanded = (next: boolean) => {
    setExpanded(next)
    try { localStorage.setItem(RECENT_ACTIVITY_OPEN_KEY, next ? "1" : "0") } catch { /* ignore */ }
  }
  const query = useQuery({
    queryKey: ["tasks", "recent-preview"],
    queryFn: () => api<TaskPage>(`/api/tasks/page?limit=${RECENT_ACTIVITY_LIMIT}`),
    enabled: live,
    refetchInterval: 10_000,
    staleTime: 10_000,
  })

  const items: Task[] = React.useMemo(() => {
    if (!live) return demoItems
    return (query.data?.tasks ?? []).slice(0, RECENT_ACTIVITY_LIMIT).map(toTask)
  }, [demoItems, live, query.data?.tasks])

  const openIndex = openKey ? items.findIndex((t) => String(t.id) === openKey) : -1
  const openSummary = openIndex >= 0 ? items[openIndex] : null

  const loading = live && query.isPending
  if (!loading && !items.length) return null

  return (
    <>
      <Collapsible open={expanded} onOpenChange={toggleExpanded} className="mt-10 flex w-full max-w-[640px] flex-col gap-1 border-t border-border/60 pt-4 text-left">
        <div className="flex items-center justify-between px-2.5 pb-0.5">
          <CollapsibleTrigger asChild>
            <button
              type="button"
              className="-ml-1 inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
            >
              <ChevronDown className={cn("size-3.5 transition-transform", !expanded && "-rotate-90")} />
              <span>{tr("最近活动")}</span>
            </button>
          </CollapsibleTrigger>
          <a
            href={pathOf("activity")}
            className="rounded-md px-1.5 py-0.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
          >
            {tr("查看全部")}
          </a>
        </div>
        <CollapsibleContent>
          {loading ? (
            <SkeletonGroup aria-label={tr("加载中")} className="flex flex-col gap-0.5">
              {Array.from({ length: 5 }, (_, i) => (
                <div key={i} className="flex h-9 w-full items-center gap-2.5 px-2.5">
                  <Skeleton className="size-3.5 shrink-0 rounded-full" />
                  <Skeleton className={cn("h-3.5 max-w-full", i === 0 ? "w-56" : i === 1 ? "w-44" : i === 2 ? "w-64" : i === 3 ? "w-48" : "w-52")} />
                  <Skeleton className="ml-auto h-3 w-16 shrink-0" />
                </div>
              ))}
            </SkeletonGroup>
          ) : (
            <div className="flex flex-col gap-0.5">
              {items.map((t) => {
                const Icon = SOURCE_ICON[t.source] ?? MessageCircle
                const highlightStatus = t.status === "review" || t.status === "failed" || t.status === "running"
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setOpenKey(String(t.id))}
                    className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm transition-colors hover:bg-accent/60"
                  >
                    <Icon className="size-3.5 shrink-0 text-muted-foreground/70" />
                    <span className="min-w-0 flex-1 truncate text-foreground">{t.title}</span>
                    <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
                      {highlightStatus && (
                        <>
                          <span
                            className={cn(
                              "font-medium",
                              t.status === "review" && "text-warning",
                              t.status === "failed" && "text-destructive",
                              t.status === "running" && "text-foreground/80",
                            )}
                          >
                            {STATUS_LABEL[t.status]}
                          </span>
                          <span>·</span>
                        </>
                      )}
                      <span className="hidden sm:inline">{t.source}</span>
                      <span className="hidden sm:inline">·</span>
                      <span>{brief(`${t.day} ${t.time}`)}</span>
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </CollapsibleContent>
      </Collapsible>
      <TaskDetailDialog
        openKey={openKey}
        summary={openSummary}
        onClose={() => setOpenKey(null)}
        previous={openIndex > 0 ? () => setOpenKey(String(items[openIndex - 1].id)) : undefined}
        next={openIndex >= 0 && openIndex < items.length - 1 ? () => setOpenKey(String(items[openIndex + 1].id)) : undefined}
        onCopyAsNew={(task) => {
          const prompt = task.goal || task.title
          if (prompt) onCopyPrompt(prompt)
        }}
        onDecideLocal={(task, ok) => {
          setDemoItems((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: ok ? "running" : "failed", approval: undefined } : t)))
        }}
      />
    </>
  )
}

export function NewChatPage() {
  const { live } = useSession()
  const [text, setText] = React.useState("")
  const [attachments, setAttachments] = React.useState<ComposerAttachment[]>([])
  const textareaRef = React.useRef<HTMLTextAreaElement>(null)

  React.useLayoutEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${el.scrollHeight}px`
    if (el.selectionStart === el.value.length) {
      const vp = el.closest<HTMLElement>("[data-slot=scroll-area-viewport]")
      if (vp) vp.scrollTop = vp.scrollHeight
    }
  }, [text])

  const submit = React.useCallback(
    (value?: string) => {
      const prompt = (value ?? text).trim()
      if (!prompt) return
      if (live) {
        toast.info(tr("当前历史会话接口为只读，可前往「实时对话」发起语音或实时交流"))
        return
      }
      const created = createDemoSession(prompt)
      setText("")
      setAttachments([])
      navigate(`sessions/${encodeURIComponent(created.session_id)}`)
    },
    [live, text],
  )

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      submit()
    }
  }

  return (
    <div className="flex flex-1 flex-col items-center px-6 pt-16 pb-16 sm:pt-24">
      <div className="w-full max-w-[640px]">
        <div className="mb-3.5 flex items-center pl-1">
          <StevinLogo className="h-5 w-auto text-foreground" />
          <h1 className="sr-only">Stevin</h1>
        </div>

        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs transition-[border-color,box-shadow] focus-within:border-ring/60 focus-within:shadow-sm">
          <ComposerAttachmentPills
            items={attachments}
            onRemove={(id) =>
              setAttachments((prev) => prev.filter((item) => item.id !== id))
            }
            className="px-3.5 pt-3"
          />
          <ScrollArea className="max-h-[280px] w-full overflow-hidden [&>[data-slot=scroll-area-scrollbar]]:py-2 [&>[data-slot=scroll-area-viewport]]:max-h-[280px] [&>[data-slot=scroll-area-viewport]>div]:!block">
            <textarea
              ref={textareaRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={onKeyDown}
              rows={2}
              placeholder={tr("输入你想让 Stevin 帮忙处理的事…")}
              aria-label={tr("新建|对话")}
              className="block w-full resize-none overflow-hidden bg-transparent px-4 pt-3.5 pb-1.5 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none"
            />
          </ScrollArea>
          <div className="flex items-center justify-between px-2.5 pb-2.5">
            <div className="flex items-center gap-1">
              <ComposerAttachMenu
                live={live}
                side="bottom"
                onAttach={(item) =>
                  setAttachments((prev) =>
                    prev.some((x) => x.id === item.id) ? prev : [...prev, item],
                  )
                }
              />
            </div>

            <div className="flex items-center gap-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    asChild
                    variant="ghost"
                    size="icon-sm"
                    className="size-8 rounded-lg text-muted-foreground hover:text-foreground"
                  >
                    <a href={pathOf("live")} aria-label={tr("实时对话")}>
                      <Mic className="size-4" />
                    </a>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{tr("实时对话")}</TooltipContent>
              </Tooltip>

              {text.trim() ? (
                <Button
                  type="button"
                  size="icon-sm"
                  className="size-8 rounded-lg"
                  onClick={() => submit()}
                  aria-label={tr("发送")}
                >
                  <ArrowUp className="size-4" />
                </Button>
              ) : (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      asChild
                      variant="ghost"
                      size="icon-sm"
                      className="size-8 rounded-lg text-muted-foreground hover:text-foreground"
                    >
                      <a href={pathOf("live")} aria-label={tr("进入语音对话")}>
                        <AudioLines className="size-4" />
                      </a>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{tr("进入语音对话")}</TooltipContent>
                </Tooltip>
              )}
            </div>
          </div>
        </div>

        <div className="mt-2 flex items-center justify-end px-1">
          <ChatModelSelector live={live} />
        </div>
      </div>

      <RecentActivitiesPreview
        onCopyPrompt={(prompt) => {
          setText(prompt)
          requestAnimationFrame(() => textareaRef.current?.focus())
        }}
      />
    </div>
  )
}
