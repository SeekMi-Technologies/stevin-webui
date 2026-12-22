// "+ New" landing page: centered composer for starting a new conversation,
// aligned with Stevin's shadcn/ui design system and the sidebar Recents flow.

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowUp, ChevronDown, GitBranch, LoaderCircle, MessageCircle, Mic, Monitor, Zap } from "lucide-react"

import { StevinLogo } from "@/components/brand"
import { GetStartedSection, useGetStarted } from "@/components/get-started"
import { TaskDetailDialog } from "@/components/task-detail-dialog"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton, SkeletonGroup } from "@/components/ui/skeleton"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { STATUS_LABEL, tasks as seed, type Task } from "@/data"
import { tr } from "@/i18n"
import { api, errorText } from "@/lib/api"
import { navigate, pathOf } from "@/lib/router"
import { ORIGIN_LABEL, toTask, type CoreTaskRow, type TaskPage } from "@/lib/tasks"
import { tasksPollInterval } from "@/lib/polling"
import { brief, dayTime } from "@/lib/time"
import { toast } from "@/lib/toast"
import { cn, TAP_TARGET } from "@/lib/utils"
import { useSession } from "@/session"

const RECENT_ACTIVITY_LIMIT = 8
// Read more than is shown: an automation that ran twenty times in a row folds into one row.
const RECENT_ACTIVITY_FETCH = 40
const RECENT_ACTIVITY_OPEN_KEY = "stevin-recent-activity-open"
const SOURCE_ICON: Record<string, typeof Zap> = {
  [ORIGIN_LABEL.agent]: MessageCircle,
  [tr("飞书")]: MessageCircle,
  [tr("控制台")]: Monitor,
  [tr("自动化|来源")]: Zap,
  [tr("实时对话")]: Mic,
  [tr("GitHub")]: GitBranch,
}

function RecentActivitiesPreview({
  demoItems,
  expanded,
  onToggleExpanded,
  onDecideLocal,
  compactTop = false,
}: {
  demoItems: Task[]
  expanded: boolean
  onToggleExpanded: (next: boolean) => void
  onDecideLocal: (task: Task, ok: boolean) => void
  compactTop?: boolean
}) {
  const { live } = useSession()
  const [openKey, setOpenKey] = React.useState<string | null>(null)
  const query = useQuery({
    queryKey: ["tasks", "recent-preview"],
    queryFn: () => api<TaskPage>(`/api/tasks/page?limit=${RECENT_ACTIVITY_FETCH}`),
    enabled: live,
    refetchInterval: (q) => {
      if (!expanded || (q.state.error && !q.state.data)) return false
      return tasksPollInterval(q.state.data?.tasks, { activeMs: 5_000, idleMs: 60_000 })
    },
    staleTime: 10_000,
  })

  const all: Task[] = React.useMemo(() => {
    if (!live) return demoItems
    return (query.data?.tasks ?? []).map(toTask)
  }, [demoItems, live, query.data?.tasks])
  const pageHasMore = live && query.data?.next_cursor != null
  // The same fold as the Activity page: consecutive finished runs of one automation are one row.
  const runs = React.useMemo(() => {
    const counts = new Map<Task["id"], number>()
    const lowerBounds = new Set<Task["id"]>()
    const heads: Task[] = []
    for (const [index, t] of all.entries()) {
      const head = heads[heads.length - 1]
      if (head && t.automation && t.status === "done" && head.status === "done" && head.automation === t.automation) {
        counts.set(head.id, (counts.get(head.id) ?? 1) + 1)
        if (pageHasMore && index === all.length - 1) lowerBounds.add(head.id)
      } else heads.push(t)
    }
    return { items: heads.slice(0, RECENT_ACTIVITY_LIMIT), counts, lowerBounds }
  }, [all, pageHasMore])
  const items = runs.items

  const openIndex = openKey ? items.findIndex((t) => String(t.id) === openKey) : -1
  const openSummary = openIndex >= 0 ? items[openIndex] : null

  const loading = live && query.isPending

  if (live && query.isError && !query.data) {
    return (
      <div role="status" className="mt-10 flex w-full max-w-[640px] flex-wrap items-center gap-2 border-t border-border/60 pt-4 text-sm text-muted-foreground">
        {tr("无法加载最近活动")}
        <Button size="sm" variant="outline" onClick={() => void query.refetch()}>{tr("重试")}</Button>
      </div>
    )
  }

  if (!loading && !items.length) return null

  return (
    <>
      <Collapsible
        open={expanded}
        onOpenChange={onToggleExpanded}
        className={cn(
          "flex w-full max-w-[640px] flex-col gap-1 border-t border-border/60 pt-4 text-left",
          compactTop ? "mt-6" : "mt-10",
        )}
      >
        <div className="flex items-center justify-between px-2.5 pb-0.5">
          <CollapsibleTrigger asChild>
            <button
              type="button"
              className={cn("-ml-1 inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground", TAP_TARGET)}
            >
              <ChevronDown className={cn("size-3.5 transition-transform", !expanded && "-rotate-90")} />
              <span>{tr("最近活动")}</span>
            </button>
          </CollapsibleTrigger>
          <a
            href={pathOf("activity")}
            className={cn("rounded-md px-1.5 py-0.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground", TAP_TARGET)}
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
                const runCount = runs.counts.get(t.id) ?? 1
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
                      {runCount > 1 && (
                        <>
                          <span>{tr("连续 {0} 次运行", [`${runCount}${runs.lowerBounds.has(t.id) ? "+" : ""}`])}</span>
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
        onCopyAsNew={({ title, goal }) => navigate("activity", { state: { taskDraft: { title, goal: goal.trim() ? goal : title } } })}
        onDecideLocal={onDecideLocal}
      />
    </>
  )
}

export function NewChatPage() {
  const { live, can, visible } = useSession()
  const queries = useQueryClient()
  const mayCreate = can("tasks:write")
  const onboarding = useGetStarted()
  const [text, setText] = React.useState("")
  const [demoItems, setDemoItems] = React.useState<Task[]>(() => seed.slice(0, RECENT_ACTIVITY_LIMIT))
  const [activitiesExpanded, setActivitiesExpanded] = React.useState(() => {
    try { return localStorage.getItem(RECENT_ACTIVITY_OPEN_KEY) !== "0" } catch { return true }
  })
  const textareaRef = React.useRef<HTMLTextAreaElement>(null)

  const toggleActivitiesExpanded = React.useCallback((next: boolean) => {
    setActivitiesExpanded(next)
    try { localStorage.setItem(RECENT_ACTIVITY_OPEN_KEY, next ? "1" : "0") } catch { /* ignore */ }
  }, [])

  const creation = useMutation({
    mutationFn: (body: { title: string; goal: string }) =>
      api<{ id: string }>("/api/tasks", { method: "POST", body }),
    onSuccess: (created, body) => {
      setText("")
      toggleActivitiesExpanded(true)
      queries.setQueryData<TaskPage>(["tasks", "recent-preview"], (prev) => {
        const optimistic: CoreTaskRow = {
          id: created.id,
          title: body.title,
          status: "in_progress",
          origin: "ui",
          automation_id: null,
          model: "",
          model_display_name: "",
          created: new Date().toISOString(),
          finished: null,
        }
        if (!prev) {
          return {
            tasks: [optimistic],
            counts: { all: 1, routine: 0, review: 0, failed: 0, done: 0 },
            anchor: null,
            next_cursor: null,
            has_newer: false,
          }
        }
        if (prev.tasks.some((t) => String(t.id) === String(created.id))) return prev
        return {
          ...prev,
          tasks: [optimistic, ...prev.tasks].slice(0, RECENT_ACTIVITY_LIMIT),
        }
      })
      toast.success(tr("任务已提交"), { description: body.title })
    },
    onError: (error) => toast.error(errorText(error)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["tasks"] }),
  })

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
      const goal = (value ?? text).trim()
      if (!goal || creation.isPending) return
      const title = goal.split(/\r?\n/)[0].slice(0, 40)
      if (live) {
        if (!mayCreate) return
        creation.mutate({ title, goal })
        return
      }
      const task: Task = {
        id: Math.max(0, ...demoItems.map((t) => Number(t.id)), ...seed.map((t) => Number(t.id))) + 1,
        title,
        goal,
        status: "running",
        requester: tr("我"),
        source: tr("控制台"),
        day: tr("今天"),
        time: dayTime(new Date().toISOString())?.time ?? "",
        duration: "—",
        model: "gpt-5.1",
        steps: [tr("已开始")],
      }
      seed.unshift(task)
      setDemoItems((prev) => [task, ...prev.filter((t) => t.id !== task.id)].slice(0, RECENT_ACTIVITY_LIMIT))
      toggleActivitiesExpanded(true)
      setText("")
      toast.success(tr("任务已提交"), { description: title })
    },
    [creation, demoItems, live, mayCreate, text, toggleActivitiesExpanded],
  )

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      submit()
    }
  }

  const hasOnboarding = onboarding.visible

  return (
    <div
      className={cn(
        "flex flex-1 flex-col items-center px-6 pb-12",
        hasOnboarding ? "pt-10 sm:pt-14" : "pt-20 sm:pt-[16vh]",
      )}
    >
      <div className="w-full max-w-[640px]">
        <div className="mb-3.5 flex items-center pl-1">
          <StevinLogo className="h-5 w-auto text-foreground" />
          <h1 className="sr-only">Stevin</h1>
        </div>

        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs transition-[border-color,box-shadow] focus-within:border-ring/60 focus-within:shadow-sm">
          <ScrollArea className="max-h-[280px] w-full overflow-hidden [&>[data-slot=scroll-area-scrollbar]]:py-2 [&>[data-slot=scroll-area-viewport]]:max-h-[280px] [&>[data-slot=scroll-area-viewport]>div]:!block">
            <textarea
              ref={textareaRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={onKeyDown}
              disabled={creation.isPending || (live && !mayCreate)}
              rows={2}
              placeholder={!live || mayCreate ? tr("输入你想让 Stevin 帮忙处理的事…") : tr("当前账号没有创建任务的权限。")}
              aria-label={tr("新建|对话")}
              className="block w-full resize-none overflow-hidden bg-transparent px-4 pt-3.5 pb-1.5 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none disabled:opacity-60"
            />
          </ScrollArea>
          <div className="flex items-center justify-end px-2.5 pb-2.5">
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

              <Button
                type="button"
                size="icon-sm"
                className="size-8 rounded-lg"
                disabled={!text.trim() || creation.isPending || (live && !mayCreate)}
                onClick={() => submit()}
                aria-label={tr("发送")}
              >
                {creation.isPending ? <LoaderCircle className="size-4 animate-spin" /> : <ArrowUp className="size-4" />}
              </Button>
            </div>
          </div>
        </div>
        {hasOnboarding && <div className="mt-6"><GetStartedSection items={onboarding.items} onSkip={onboarding.skip} checklistRef={onboarding.checklistRef} /></div>}
        {onboarding.dialog}
      </div>

      {visible("activity") && <RecentActivitiesPreview
        demoItems={demoItems}
        expanded={activitiesExpanded}
        onToggleExpanded={toggleActivitiesExpanded}
        compactTop={hasOnboarding}
        onDecideLocal={(task, ok) => {
          setDemoItems((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: ok ? "running" : "failed", approval: undefined } : t)))
        }}
      />}
    </div>
  )
}
