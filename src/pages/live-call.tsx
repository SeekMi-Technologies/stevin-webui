import { ItemList, ItemRow, ListIcons, ListSearch, ListSkeleton, LogoTile, MAIN_LIST_PAGE_SIZE, NoMatch, PageEmpty, TablePager, usePaged } from "@/components/page-table"
// Live (实时对话) on core: a real voice session (lib/live-call.ts) in the demo page's shape —
// the voice in the middle with the latest line under it and the call pill below, or the whole
// record; what Stevin started shows as work items, and one waiting on you can be answered here
// as well as by voice. GET /api/live/config names the assistant and the phone line.
import * as React from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
  AudioLines,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  LoaderCircle,
  Mic,
  Phone,
  Search,
  Share,
  SlidersHorizontal,
  TriangleAlert,
  X,
} from "lucide-react"

import { ConversationSkeleton, DetailTabs, HeadIcon } from "@/components/detail"
import { Markdown } from "@/components/markdown"
import {
  AssistantActions,
  SessionFindBar,
  SessionMessageRail,
  UserMessageActions,
  UserMessageFold,
  type SessionRailItem,
} from "@/components/session-elements"
import { MenuSelect } from "@/components/menu-select"
import { SETTING_CONTROL, SETTING_ICON_BUTTON, SETTING_MENU, SETTING_ROWS, SETTING_TOKENS, SettingRow } from "@/components/settings"
import { VoiceLens } from "@/components/voice-lens"
import { VoicePrompts } from "@/components/voice-prompts"
import { When } from "@/components/when"
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Bubble, BubbleContent } from "@/components/ui/bubble"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { CallControls } from "@/components/call-controls"
import { useDraftGuard } from "@/components/draft-guard"
import { TopBar } from "@/components/top-bar"
import { CALL_LEAVE } from "@/lib/live-text"
import { Item, ItemFooter, ItemTitle } from "@/components/ui/item"
import { Message, MessageContent, MessageFooter } from "@/components/ui/message"
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { FieldGroup } from "@/components/ui/field"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton, SkeletonGroup } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace"
import { tr } from "@/i18n"
import { api, errorText } from "@/lib/api"
import { useLiveCall, type CallError, type Job } from "@/lib/live-call"
import { DEFAULT_MIC, micOptions, pickMic, saveMic, savedMic } from "@/lib/mic"
import { liveCallsQuery, liveConfigQuery } from "@/lib/page-queries"
import { navigate, pathOf } from "@/lib/router"
import { useSession } from "@/session"
import { toast } from "@/lib/toast"

// A past call as core serves it (console/routers/live.py): one row in the list, the
// read-back timeline when one is opened. Both are the operator's own calls only.
export type CallRow = { call_sid: string; started_at: string; duration_s: number | null; end_reason: string; turns: number | null; first_words: string }
type CallItem = { at: string; who: "you" | "stevin" | "job"; text?: string; job?: { id: string; title: string; state: string; result: string; request?: string } }
type CallDetail = { call_sid: string; items: CallItem[]; duration_s: number | null; end_reason: string; turns: number | null }
import { brand, cn } from "@/lib/utils"

export type LiveConfig = { assistant_name: string; live_ready: boolean; caller_display_name: string; phone_line?: string; phone_display?: string; phone_bound?: string | null }

const HIFI_KEY = "stevin-live-hifi"
const ERROR_TEXT: Record<CallError, string> = {
  unavailable: tr("实时对话暂时不可用，请稍后再试。"),
  refused: tr("这次没能接通，请再试一次。"),
  network: tr("网络连接失败，检查网络后重试。"),
  mic: tr("没能打开麦克风。在地址栏的网站设置里把麦克风改为「允许」，然后重试。"),
  dropped: tr("连接断了。网络恢复后再开始一次。"),
}
// The state's dot: muted when idle/muted, amber while waiting on you.
const DOT: Record<string, string> = { ready: "bg-muted-foreground/40", waiting: "bg-warning", muted: "bg-muted-foreground/40" }
const mmss = (secs: number) => `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`

type DecideJob = (job: Job, choice: "send" | "drop" | "approved" | "rejected" | "cancel") => void

function ApprovalCard({
  job,
  onDecide,
  voiceHint,
  muted,
}: {
  job: Job
  onDecide?: DecideJob
  voiceHint?: boolean
  muted?: boolean
}) {
  const { visible } = useSession()
  const isApproval = job.state === "approval"
  const title = job.title || job.request
  const heading = isApproval ? tr("等待你批准") : tr("需要你确认")
  return (
    <div className="w-full shrink-0">
      <Item
        variant="outline"
        role="group"
        aria-label={heading}
        className="flex-col items-stretch gap-3 rounded-xl bg-background p-4 text-left motion-safe:animate-in motion-safe:fade-in"
      >
        <div className="flex items-center justify-between gap-2">
          <ItemTitle className="min-w-0 leading-6">{heading}</ItemTitle>
          <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
            <span className="size-1.5 rounded-full bg-warning" aria-hidden="true" />
            {tr("待处理")}
          </span>
        </div>
        <div className="max-h-56 overflow-y-auto rounded-xl bg-secondary px-3 py-2.5 text-sm leading-6 whitespace-pre-wrap [overflow-wrap:anywhere] text-foreground">
          {title}
        </div>
        {job.error && <p className="text-xs text-destructive">{job.error}</p>}
        {onDecide ? <ItemFooter className="flex-wrap items-center justify-between gap-2">
          {voiceHint && !isApproval ? (
            <p className="flex min-w-0 items-center gap-1.5 text-xs leading-5 text-muted-foreground">
              <Mic className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {muted ? tr("麦克风已静音，请用按钮确认。") : tr("也可以直接说「好」或「不」")}
              </span>
            </p>
          ) : (
            <span />
          )}
          <div className="ml-auto flex items-center gap-2">
            <Button
              variant="ghost"
              disabled={!!job.deciding}
              onClick={() => onDecide(job, isApproval ? "rejected" : "drop")}
            >
              {isApproval ? tr("拒绝") : tr("放弃")}
            </Button>
            <Button
              disabled={!!job.deciding}
              onClick={() => onDecide(job, isApproval ? "approved" : "send")}
            >
              {job.deciding === "yes" ? <Spinner /> : null}
              {isApproval ? tr("批准") : tr("确认")}
            </Button>
          </div>
        </ItemFooter> : job.task_id && visible("activity") && (
          <ItemFooter className="justify-end">
            <Button asChild>
              <a href={pathOf(`activity/${encodeURIComponent(job.task_id)}`)}>{tr("查看任务")}</a>
            </Button>
          </ItemFooter>
        )}
      </Item>
    </div>
  )
}

function ApprovalReceipt({
  title,
  state,
  detail,
}: {
  title: string
  state: "approved" | "rejected" | "cancelled"
  detail?: string
}) {
  const [open, setOpen] = React.useState(false)
  const label =
    state === "approved"
      ? tr("已批准")
      : state === "rejected"
        ? tr("已拒绝")
        : tr("已取消")
  const hasDetail = Boolean(detail?.trim())
  const status = state === "rejected" ? "error" : undefined

  if (!hasDetail) {
    return (
      <Trace>
        <TraceLine status={status}>
          <TraceTitle>{title ? `${label} · ${title}` : label}</TraceTitle>
        </TraceLine>
      </Trace>
    )
  }

  return (
    <Trace>
      <TraceCollapsible open={open} onOpenChange={setOpen}>
        <TraceCollapsibleTrigger>
          <TraceLine status={status}>
            <TraceTitle>{title ? `${label} · ${title}` : label}</TraceTitle>
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent>
          <Markdown breaks text={detail!} className="text-xs [&_table]:text-xs" />
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  )
}

function JobResultCard({
  result,
  failed,
  forceExpanded = false,
}: {
  result: string
  failed?: boolean
  forceExpanded?: boolean
}) {
  const [collapsed, setCollapsed] = React.useState(false)
  const [expanded, setExpanded] = React.useState(false)
  const [overflows, setOverflows] = React.useState(false)
  const [copied, setCopied] = React.useState(false)
  const clipRef = React.useRef<HTMLDivElement>(null)
  const isExpanded = expanded || forceExpanded

  React.useLayoutEffect(() => {
    const el = clipRef.current
    if (!el || collapsed || isExpanded) return
    const measure = () => setOverflows(el.scrollHeight > el.clientHeight + 2)
    measure()
    if (typeof ResizeObserver === "undefined") return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [result, collapsed, isExpanded])

  const handleCopy = () => {
    void navigator.clipboard?.writeText(result).then(
      () => {
        setCopied(true)
        toast.success(tr("已复制结果"))
        window.setTimeout(() => setCopied(false), 1600)
      },
      () => toast.error(tr("复制失败")),
    )
  }

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border/80 bg-background px-4 py-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <span
          className={cn(
            "text-xs",
            failed ? "font-medium text-destructive" : "text-muted-foreground",
          )}
        >
          {tr("执行结果")}
        </span>
        <div className="-my-1 -mr-1 flex shrink-0 items-center gap-0.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={tr("复制结果")}
                onClick={handleCopy}
                className="size-6 rounded-md text-muted-foreground hover:text-foreground"
              >
                {copied ? (
                  <Check className="size-3" strokeWidth={1.65} />
                ) : (
                  <Copy className="size-3" strokeWidth={1.65} />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent>{tr("复制结果")}</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={collapsed ? tr("展开结果") : tr("收起结果")}
                aria-expanded={!collapsed}
                onClick={() => setCollapsed((v) => !v)}
                className="size-6 rounded-md text-muted-foreground hover:text-foreground"
              >
                {collapsed ? (
                  <ChevronDown className="size-3" strokeWidth={1.65} />
                ) : (
                  <ChevronUp className="size-3" strokeWidth={1.65} />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent>{collapsed ? tr("展开结果") : tr("收起结果")}</TooltipContent>
          </Tooltip>
        </div>
      </div>
      {!collapsed && (
        <div>
          <div
            ref={clipRef}
            className={cn(
              !isExpanded && "max-h-64 overflow-hidden",
              !isExpanded &&
                overflows &&
                "[mask-image:linear-gradient(to_bottom,black_calc(100%-36px),transparent)]",
            )}
          >
            <Markdown
              breaks
              text={result}
              className="[&_table]:text-[13px] [&_table]:leading-5"
            />
          </div>
          {!forceExpanded && (overflows || expanded) && (
            <div className="mt-1.5 flex justify-end">
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                {expanded ? (
                  <>
                    <ChevronUp className="size-3" />
                    <span>{tr("收起")}</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="size-3" />
                    <span>{tr("展开全部")}</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function JobTrace({
  title,
  state,
  steps = [],
  result,
  error,
  canCancel,
  cancelling,
  onCancel,
  forceExpanded = false,
}: {
  title: string
  state: string
  steps?: { key: string; text: string; state?: string }[]
  result?: string
  error?: string
  canCancel?: boolean
  cancelling?: boolean
  onCancel?: () => void
  forceExpanded?: boolean
}) {
  const running = state === "running"
  const failed = state === "failed"
  const cancelled = state === "cancelled"
  const rejected = state === "rejected" || state === "dropped"
  const [open, setOpen] = React.useState(running)

  if (rejected || (cancelled && !result?.trim())) {
    return (
      <ApprovalReceipt
        title={title}
        state={rejected ? "rejected" : "cancelled"}
        detail={result || error}
      />
    )
  }

  const visibleSteps = steps.filter((s) => s.text && s.text !== "…")
  const items = visibleSteps.length > 0
    ? visibleSteps.map((s) => ({
        label: s.text,
        status: s.state === "failed" ? "error" : running ? "running" : "done",
      }))
    : [{
        label: title,
        status: failed ? "error" : running ? "running" : "done",
      }]
  const singleStep = items.length === 1
  const latestLabel = items[items.length - 1]?.label ?? title
  const primaryLabel = singleStep
    ? running
      ? tr("正在执行 · {0}", [items[0].label])
      : failed
        ? tr("执行失败 · {0}", [items[0].label])
        : cancelled
          ? tr("已取消 · {0}", [items[0].label])
          : items[0].label
    : running
      ? tr("正在执行…")
      : failed
        ? tr("执行失败")
        : cancelled
          ? tr("已取消")
          : tr("已执行 {0} 个步骤", [items.length])
  const secondaryLabel = !singleStep && latestLabel ? latestLabel : null
  const traceStatus = running ? "running" : failed ? "error" : undefined

  return (
    <div className="flex w-full min-w-0 flex-col gap-2.5">
      <div className="flex items-start gap-2">
        <Trace className="min-w-0 flex-1">
          {items.length > 1 ? (
            <TraceCollapsible open={open} onOpenChange={setOpen}>
              <TraceCollapsibleTrigger>
                <TraceLine status={traceStatus}>
                  <TraceTitle>{primaryLabel}</TraceTitle>
                  {secondaryLabel && (
                    <TraceDescription className="hidden max-w-60 truncate text-xs sm:inline">
                      {secondaryLabel}
                    </TraceDescription>
                  )}
                </TraceLine>
              </TraceCollapsibleTrigger>
              <TraceCollapsibleContent className="border-l-0 pt-2 pl-0">
                <div className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/80 bg-background">
                  {items.map((step, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-2.5 px-3.5 py-2.5 text-[13px] text-muted-foreground transition-colors hover:bg-muted/30"
                    >
                      {step.status === "running" && (
                        <LoaderCircle className="size-3.5 shrink-0 animate-spin" />
                      )}
                      <span className="min-w-0 flex-1 break-words text-foreground/90">
                        {step.label}
                      </span>
                      {step.status === "error" && (
                        <span className="shrink-0 text-xs font-medium text-destructive">{tr("失败")}</span>
                      )}
                    </div>
                  ))}
                </div>
              </TraceCollapsibleContent>
            </TraceCollapsible>
          ) : (
            <TraceLine status={traceStatus}>
              <TraceTitle className="whitespace-normal break-words">{primaryLabel}</TraceTitle>
            </TraceLine>
          )}
        </Trace>
        {canCancel && onCancel && (
          <Button
            size="sm"
            variant="ghost"
            className="h-6 shrink-0 px-2 text-xs text-muted-foreground"
            disabled={cancelling}
            onClick={onCancel}
          >
            {tr("取消")}
          </Button>
        )}
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
      {result?.trim() && (
        <JobResultCard result={result} failed={failed} forceExpanded={forceExpanded} />
      )}
    </div>
  )
}

function WorkItem({ job, onDecide }: { job: Job; onDecide?: DecideJob }) {
  const waiting = job.state === "confirm" || (job.state === "approval" && !!job.approval_id)
  if (waiting) return <ApprovalCard job={job} onDecide={onDecide} />
  const running = job.state === "running"
  return (
    <JobTrace
      title={job.title || job.request || tr("正在思考…")}
      state={job.state}
      steps={job.steps}
      result={job.result}
      error={running ? job.error : undefined}
      canCancel={!!onDecide && running && job.mode === "client"}
      cancelling={!!job.deciding}
      onCancel={() => onDecide?.(job, "cancel")}
    />
  )
}

type LiveTab = "voice" | "transcript" | "history"

function CallDetailView({ callSid, summary, onNewCall }: { callSid: string; summary?: CallRow; onNewCall: () => void }) {
  const detail = useQuery({
    queryKey: ["live", "calls", callSid],
    queryFn: () => api<CallDetail>(`/api/live/calls/${encodeURIComponent(callSid)}`),
  })
  const [findOpen, setFindOpen] = React.useState(false)
  const [findQuery, setFindQuery] = React.useState("")
  const [findIndex, setFindIndex] = React.useState(0)
  const [activeRailId, setActiveRailId] = React.useState<number | null>(null)
  const items = React.useMemo(() => detail.data?.items ?? [], [detail.data?.items])
  const firstUserLine = items.find((i) => i.who === "you" && i.text?.trim())?.text?.trim()
  const title = summary?.first_words || firstUserLine || tr("语音通话")

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "f") {
        e.preventDefault()
        setFindOpen(true)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  const railItems = React.useMemo<SessionRailItem[]>(() => {
    const out: SessionRailItem[] = []
    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      if (item.who !== "you" || !item.text?.trim()) continue
      let reply: string | undefined
      for (let j = i + 1; j < items.length; j++) {
        if (items[j].who === "you") break
        if (items[j].who === "stevin" && items[j].text?.trim()) {
          reply = items[j].text
          break
        }
      }
      out.push({ id: i, prompt: item.text, reply })
    }
    return out
  }, [items])

  const normalizedQuery = findOpen ? findQuery.trim().toLowerCase() : ""
  const findMatches = React.useMemo(() => {
    if (!normalizedQuery) return [] as number[]
    const out: number[] = []
    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      const hay = [item.text, item.job?.title, item.job?.request, item.job?.result]
        .filter(Boolean)
        .join("\n")
        .toLowerCase()
      if (hay.includes(normalizedQuery)) out.push(i)
    }
    return out
  }, [items, normalizedQuery])

  const clampedFindIndex = findMatches.length
    ? ((findIndex % findMatches.length) + findMatches.length) % findMatches.length
    : 0
  const activeFindIdx = findMatches[clampedFindIndex] ?? null

  const scrollToItem = React.useCallback((idx: number) => {
    const el = document.querySelector<HTMLElement>(`[data-call-item-idx="${idx}"]`)
    if (!el) return
    el.scrollIntoView({ behavior: "smooth", block: "start" })
    setActiveRailId(idx)
  }, [])

  React.useEffect(() => {
    if (activeFindIdx == null) return
    const el = document.querySelector<HTMLElement>(`[data-call-item-idx="${activeFindIdx}"]`)
    el?.scrollIntoView({ behavior: "smooth", block: "center" })
  }, [activeFindIdx])

  return (
    <div className="flex h-full min-h-0 flex-row">
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar slot="title">
          <div className="flex max-w-[min(64vw,36rem)] items-center gap-1.5">
            <span className="truncate text-sm font-medium text-foreground">{title}</span>
          </div>
        </TopBar>

        <TopBar slot="actions">
          <ListIcons>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant={findOpen ? "secondary" : "ghost"}
                  size="icon"
                  aria-label={tr("在当前对话中查找")}
                  aria-pressed={findOpen}
                  onClick={() => setFindOpen((v) => !v)}
                >
                  <Search />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{tr("在当前对话中查找")}</TooltipContent>
            </Tooltip>
            <HeadIcon
              label={tr("复制通话记录链接")}
              onClick={() => {
                void navigator.clipboard.writeText(window.location.href).then(
                  () => toast.success(tr("链接已复制。只有你能通过此链接查看通话记录。")),
                  () => toast.error(tr("复制失败")),
                )
              }}
            >
              <Share />
            </HeadIcon>
          </ListIcons>
          <Button aria-label={tr("新通话")} onClick={onNewCall}>
            <Mic data-icon="inline-start" className="max-sm:m-0" />
            <span className="max-sm:hidden">{tr("新通话")}</span>
          </Button>
        </TopBar>

        <MessageScrollerProvider>
          <MessageScroller className="relative flex-1">
            {findOpen && (
              <SessionFindBar
                query={findQuery}
                onQueryChange={(q) => {
                  setFindQuery(q)
                  setFindIndex(0)
                }}
                matchCount={findMatches.length}
                activeIndex={clampedFindIndex}
                onStep={(dir) => {
                  if (!findMatches.length) return
                  setFindIndex((i) => (i + dir + findMatches.length) % findMatches.length)
                }}
                onClose={() => {
                  setFindOpen(false)
                  setFindQuery("")
                  setFindIndex(0)
                }}
              />
            )}
            <SessionMessageRail
              items={railItems}
              activeId={activeRailId}
              onSelect={scrollToItem}
            />
            <MessageScrollerViewport>
              <MessageScrollerContent className="mx-auto w-full max-w-[740px] gap-2 px-6 pt-4 pb-10">
                {detail.isLoading ? (
                  <ConversationSkeleton />
                ) : detail.isError ? (
                  <div className="flex flex-col items-center gap-3 py-12 text-center">
                    <p className="text-sm text-muted-foreground">
                      {tr("加载通话记录失败")}：{errorText(detail.error)}
                    </p>
                    <Button variant="outline" size="sm" onClick={() => void detail.refetch()}>{tr("重试")}</Button>
                  </div>
                ) : items.length === 0 ? (
                  <p className="py-12 text-center text-sm text-muted-foreground">
                    {tr("暂无通话内容")}
                  </p>
                ) : (
                  items.map((item, i) => {
                    const isFindMatch = findMatches.includes(i)
                    const isActiveFind = activeFindIdx === i
                    const findHighlight = isActiveFind
                      ? "rounded-xl bg-info-soft/40 p-3 ring-1 ring-info-border"
                      : isFindMatch
                        ? "rounded-xl bg-info-soft/20 p-2 ring-1 ring-info-border/60"
                        : undefined
                    return (
                      <MessageScrollerItem
                        key={i}
                        data-call-item-idx={i}
                        className="scroll-mt-4"
                      >
                        {item.who === "job" && item.job ? (
                          <Message align="start" className={cn("transition-colors", findHighlight)}>
                            <MessageContent>
                              <JobTrace
                                title={item.job.title || item.job.request || tr("已执行操作")}
                                state={item.job.state}
                                result={item.job.result}
                                forceExpanded={isFindMatch}
                              />
                            </MessageContent>
                          </Message>
                        ) : item.who === "you" ? (
                          <Message align="end" className={cn("transition-colors", findHighlight)}>
                            <MessageContent className="gap-1">
                              <Bubble align="end" variant="muted">
                                <BubbleContent className="rounded-2xl px-4 py-2.5 whitespace-pre-wrap break-words">
                                  <UserMessageFold text={item.text ?? ""} forceExpanded={isFindMatch}>
                                    {item.text}
                                  </UserMessageFold>
                                </BubbleContent>
                              </Bubble>
                              {item.text && (
                                <MessageFooter className="gap-1 px-1 opacity-0 transition-opacity group-hover/message:opacity-100 focus-within:opacity-100">
                                  <UserMessageActions text={item.text} created={item.at || null} />
                                </MessageFooter>
                              )}
                            </MessageContent>
                          </Message>
                        ) : (
                          <Message align="start" className={cn("transition-colors", findHighlight)}>
                            <MessageContent className="gap-1.5">
                              {item.text && (
                                <Markdown
                                  breaks
                                  text={item.text}
                                  className="[&_table]:text-[13px] [&_table]:leading-5"
                                />
                              )}
                              {item.text && (
                                <MessageFooter className="-mt-0.5 gap-1 px-0 opacity-0 transition-opacity group-hover/message:opacity-100 focus-within:opacity-100">
                                  <AssistantActions
                                    text={item.text}
                                    created={item.at || null}
                                  />
                                </MessageFooter>
                              )}
                            </MessageContent>
                          </Message>
                        )}
                      </MessageScrollerItem>
                    )
                  })
                )}
              </MessageScrollerContent>
            </MessageScrollerViewport>
            <MessageScrollerButton aria-label={tr("回到最新")} />
          </MessageScroller>
        </MessageScrollerProvider>
      </div>
    </div>
  )
}

const RECENT_CALLS_OPEN_KEY = "stevin-recent-calls-open"

function RecentCallsPreview({ calls, loading, onOpen, onViewAll }: { calls: CallRow[]; loading?: boolean; onOpen: (call: CallRow) => void; onViewAll: () => void }) {
  const [expanded, setExpanded] = React.useState(() => {
    try { return localStorage.getItem(RECENT_CALLS_OPEN_KEY) !== "0" } catch { return true }
  })
  const toggleExpanded = (next: boolean) => {
    setExpanded(next)
    try { localStorage.setItem(RECENT_CALLS_OPEN_KEY, next ? "1" : "0") } catch { /* ignore */ }
  }
  if (!loading && !calls.length) return null
  const preview = calls.slice(0, 3)
  return (
    <Collapsible open={expanded} onOpenChange={toggleExpanded} className="flex w-full max-w-[640px] shrink-0 flex-col gap-1 border-t border-border/60 pt-4 text-left">
      <div className="flex items-center justify-between px-2.5 pb-0.5">
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className="-ml-1 inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
          >
            <ChevronDown className={cn("size-3.5 transition-transform", !expanded && "-rotate-90")} />
            <span>{tr("最近通话")}</span>
          </button>
        </CollapsibleTrigger>
        <button
          type="button"
          onClick={onViewAll}
          className="rounded-md px-1.5 py-0.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
        >
          {tr("查看全部")}
        </button>
      </div>
      <CollapsibleContent>
        {loading ? (
          <SkeletonGroup aria-label={tr("加载中")} className="flex flex-col gap-0.5">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="flex h-9 w-full items-center gap-2.5 px-2.5">
                <Skeleton className="size-3.5 shrink-0 rounded-full" />
                <Skeleton className={cn("h-3.5 max-w-full", i === 0 ? "w-56" : i === 1 ? "w-44" : "w-64")} />
                <Skeleton className="ml-auto h-3 w-16 shrink-0" />
              </div>
            ))}
          </SkeletonGroup>
        ) : (
          <div className="flex flex-col gap-0.5">
            {preview.map((c) => (
              <button
                key={c.call_sid}
                type="button"
                onClick={() => onOpen(c)}
                className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm transition-colors hover:bg-accent/60"
              >
                <Mic className="size-3.5 shrink-0 text-muted-foreground/70" />
                <span className="min-w-0 flex-1 truncate text-foreground">{c.first_words || tr("语音通话")}</span>
                <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
                  <When value={c.started_at} className="" />
                  {c.duration_s != null && <><span>·</span><span>{mmss(Math.round(c.duration_s))}</span></>}
                </span>
              </button>
            ))}
          </div>
        )}
      </CollapsibleContent>
    </Collapsible>
  )
}

function CallHistoryList({ calls, query, loading, error, onRetry, onOpen }: { calls: CallRow[]; query: string; loading?: boolean; error?: boolean; onRetry?: () => void; onOpen: (call: CallRow) => void }) {
  const q = query.trim().toLowerCase()
  const filtered = q ? calls.filter((c) => (c.first_words || "").toLowerCase().includes(q)) : calls
  const paged = usePaged(filtered, q, MAIN_LIST_PAGE_SIZE)
  if (loading) {
    return (
      <div className="mx-auto w-full max-w-[970px] flex-1 px-6 py-2">
        <ListSkeleton rows={6} />
      </div>
    )
  }
  if (error) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 py-12 text-center">
        <p className="text-sm text-muted-foreground">{tr("加载通话记录失败")}</p>
        {onRetry && <Button variant="outline" size="sm" onClick={onRetry}>{tr("重试")}</Button>}
      </div>
    )
  }
  if (!calls.length) {
    return (
      <PageEmpty
        title={tr("还没有通话记录")}
        description={tr("开始一次实时对话后，通话记录和逐字稿会显示在这里。")}
      />
    )
  }
  if (!filtered.length) {
    return <NoMatch>{tr("没有与「{0}」匹配的通话记录", [query.trim()])}</NoMatch>
  }
  return (
    <ScrollArea type="scroll" className="h-full min-h-0 w-full flex-1 [&_[data-slot=scroll-area-viewport]>div]:block! [&>[data-slot=scroll-area-scrollbar]]:z-20">
      <div className="mx-auto flex w-full max-w-[970px] flex-col gap-3 px-6 py-2 pb-10">
        <ItemList>
          {paged.rows.map((c) => (
            <ItemRow
              key={c.call_sid}
              onOpen={() => onOpen(c)}
              media={<LogoTile><Mic /></LogoTile>}
              title={c.first_words || tr("语音通话")}
              meta={
                <span className="tabular-nums">
                  <When value={c.started_at} className="" />
                  {c.duration_s != null && <>{" · "}{tr("时长 {0}", [mmss(Math.round(c.duration_s))])}</>}
                  {c.turns != null && c.turns > 0 && <>{" · "}{tr("{0} 轮对话", [c.turns])}</>}
                </span>
              }
            />
          ))}
        </ItemList>
        <TablePager paged={paged} />
      </div>
    </ScrollArea>
  )
}

function LiveConfigDialog({
  open,
  onOpenChange,
  hifi,
  onHifiChange,
  inCall,
  phoneDisplay,
  phoneLine,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  hifi: boolean
  onHifiChange: (on: boolean) => void
  inCall: boolean
  phoneDisplay?: string
  phoneLine?: string
}) {
  const { can } = useSession()
  const [devices, setDevices] = React.useState<MediaDeviceInfo[]>([])
  const [saved, setSaved] = React.useState(savedMic)

  React.useEffect(() => {
    if (!open) return
    const media = navigator.mediaDevices
    if (!media?.enumerateDevices) return
    const read = () => { void media.enumerateDevices().then(setDevices).catch(() => {}) }
    read()
    media.addEventListener("devicechange", read)
    return () => { media.removeEventListener("devicechange", read) }
  }, [open])

  const micChoices = [{ value: DEFAULT_MIC, label: tr("系统默认") }, ...micOptions(devices)]

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        onOpenAutoFocus={(e) => {
          const panel = e.currentTarget as HTMLElement
          setSaved(savedMic())
          e.preventDefault()
          panel.focus()
        }}
        className={cn(
          "flex h-[min(85vh,720px)] w-[calc(100%-2rem)] max-w-3xl! flex-col gap-0 overflow-hidden p-0 max-sm:h-svh max-sm:w-full max-sm:max-w-full! max-sm:rounded-none",
          SETTING_TOKENS,
        )}
      >
        <div className="flex h-12 shrink-0 items-center justify-between border-b pr-2.5 pl-5">
          <DialogTitle className="text-base font-semibold">{tr("实时对话配置")}</DialogTitle>
          <DialogDescription className="sr-only">{tr("通话设备、电话接入与工作区语音提示词。")}</DialogDescription>
          <DialogClose asChild>
            <Button variant="ghost" size="icon-sm" className={SETTING_ICON_BUTTON} aria-label={tr("关闭")}>
              <X />
            </Button>
          </DialogClose>
        </div>
        <ScrollArea className="min-h-0 flex-1 [&_[data-slot=scroll-area-scrollbar]]:my-1">
          <div className="flex flex-col gap-9 px-8 py-6 max-sm:px-4">
            <section className="flex flex-col gap-2.5">
              <div className="flex flex-col gap-1">
                <h3 className="text-base font-semibold tracking-[-0.01em]">{tr("通话设置")}</h3>
                <p className="text-xs leading-5 text-muted-foreground">{tr("只保存在这台设备的浏览器里。")}</p>
              </div>
              <FieldGroup className={SETTING_ROWS}>
                <SettingRow inline label={tr("麦克风")} description={tr("允许使用麦克风后才能看到设备名称。下次通话生效。")}>
                  <MenuSelect
                    label={tr("麦克风")}
                    value={pickMic(saved, devices)}
                    onValueChange={(id) => { saveMic(id); setSaved(id); toast.success(tr("已保存")) }}
                    align="end"
                    className={SETTING_CONTROL}
                    contentClassName={SETTING_MENU}
                    options={micChoices}
                  />
                </SettingRow>
                <SettingRow inline label={tr("高保真音频")}>
                  <Switch
                    aria-label={tr("高保真音频")}
                    checked={hifi}
                    disabled={inCall}
                    onCheckedChange={onHifiChange}
                  />
                </SettingRow>
                <SettingRow inline label={tr("电话接入")}>
                  {phoneDisplay ? (
                    <a href={`tel:${phoneLine || phoneDisplay}`} className="inline-flex items-center gap-1.5 text-sm tabular-nums text-foreground hover:underline">
                      <Phone className="size-3.5 text-muted-foreground" />
                      {phoneDisplay}
                    </a>
                  ) : (
                    <span className="text-sm text-muted-foreground">{tr("未配置号码")}</span>
                  )}
                </SettingRow>
              </FieldGroup>
            </section>
            {can("models:write") && (
              <VoicePrompts phoneEnabled={Boolean(phoneDisplay)} />
            )}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  )
}

export function LiveCallPage({ sub }: { sub?: string }) {
  const qc = useQueryClient()
  const config = useQuery(liveConfigQuery)
  const callsQuery = useQuery(liveCallsQuery)
  React.useEffect(() => {
    // Clear history saved by the old cache, which survived sign-out in this tab.
    try { sessionStorage.removeItem("stevin-live-calls-cache") } catch { /* private window */ }
  }, [])
  const recentCalls = callsQuery.data?.calls ?? []
  const callsPending = callsQuery.isPending && !callsQuery.data
  const [hifi, setHifiState] = React.useState(() => { try { return localStorage.getItem(HIFI_KEY) === "1" } catch { return false } })
  const setHifi = (on: boolean) => { setHifiState(on); try { localStorage.setItem(HIFI_KEY, on ? "1" : "0") } catch { /* private window */ } }
  const call = useLiveCall({ hifi })
  const [view, setView] = React.useState<LiveTab>("voice")
  const [search, setSearch] = React.useState("")
  const [configOpen, setConfigOpen] = React.useState(false)
  const [secs, setSecs] = React.useState(0)
  const [ended, setEnded] = React.useState<number | null>(null)
  const name = brand(config.data?.assistant_name || "Stevin")
  const live = call.state === "live"
  const talked = React.useRef(0)
  React.useEffect(() => {
    if (!live || !call.startedAt) return
    const at = call.startedAt
    const t = setInterval(() => setSecs(Math.floor((Date.now() - at) / 1000)), 1000)
    // The moment the call stops being live, rounded as the call history rounds it.
    return () => { clearInterval(t); talked.current = Math.round((Date.now() - at) / 1000) }
  }, [live, call.startedAt])
  const wasLive = React.useRef(false)
  React.useEffect(() => {
    if (live) wasLive.current = true
    else if (call.state === "idle" && wasLive.current) {
      wasLive.current = false
      setEnded(talked.current)
      void qc.invalidateQueries({ queryKey: ["live", "calls"] })
      const t = setTimeout(() => void qc.invalidateQueries({ queryKey: ["live", "calls"] }), 800)
      return () => clearTimeout(t)
    }
  }, [live, call.state, qc])
  React.useEffect(() => {
    const on = () => {
      if (call.state === "connecting" || call.state === "live") {
        call.setMuted(!call.muted)
      }
    }
    window.addEventListener("hl:mute", on)
    return () => window.removeEventListener("hl:mute", on)
  }, [call])

  useDraftGuard(call.state !== "idle", CALL_LEAVE)
  // A failed start hands the focus back to 开始通话, where the keyboard and a screen reader were.
  const startButton = React.useRef<HTMLButtonElement>(null)
  const begin = () => { setSecs(0); setEnded(null); void call.start() }
  React.useEffect(() => { if (call.error && call.state === "idle") startButton.current?.focus() }, [call.error, call.state])

  const waiting = call.jobs.filter((j) => j.state === "confirm" || (j.state === "approval" && !!j.approval_id))
  const running = call.jobs.filter((j) => j.state === "running")
  // The model hears and speaks at once (full duplex), so a call has no "listening" or "speaking"
  // turn to show: only what stands apart from the talk itself — a decision it waits on, work running.
  const phase = waiting.length ? "waiting" : running.length ? "thinking" : "open"
  const label = call.state === "connecting" ? tr("正在接通…") : call.state === "ending" ? tr("正在结束…") : live && call.unstable ? tr("网络不稳，正在重连…") : !live ? tr("就绪") : call.muted && phase === "open" ? tr("已静音") : { waiting: tr("等你确认"), thinking: tr("处理中"), open: tr("通话中") }[phase]
  // The line being said now: the one that changed last, not the one that began last — your
  // words keep arriving on a line that began before Stevin's reply did.
  const last = call.lines.reduce<typeof call.lines[number] | undefined>((a, l) => !a || (l.seen ?? l.at) >= (a.seen ?? a.at) ? l : a, undefined)
  const inCall = live || call.state === "ending"
  const activeView: LiveTab = inCall
    ? (view === "transcript" ? "transcript" : "voice")
    : (view === "history" ? "history" : "voice")
  const tabs = React.useMemo(
    () =>
      [
        { id: "voice" as const, label: tr("语音") },
        { id: "history" as const, label: tr("最近通话") },
      ] as const,
    [],
  )
  const activeRunning = running[running.length - 1]
  const activeStep = activeRunning?.steps[activeRunning.steps.length - 1]?.text
  const thinkingText = (activeStep && activeStep !== "…" ? activeStep : "") || tr("正在思考…")
  const lens = call.state === "idle" ? "ready" : call.state === "connecting" ? "connecting" : call.muted && phase === "open" ? "muted" : phase === "open" ? "listening" : phase
  // Show the top status pill under VoiceLens for connecting/ending/network/thinking/muted states.
  const stated = call.state === "connecting" || call.state === "ending" || (live && (call.unstable || Boolean(activeRunning) || (call.muted && phase === "open")))

  const captionBox = React.useRef<HTMLDivElement>(null)
  const [captionOverflow, setCaptionOverflow] = React.useState(false)
  React.useLayoutEffect(() => {
    const el = captionBox.current
    if (!el) { setCaptionOverflow(false); return }
    el.scrollTop = el.scrollHeight
    setCaptionOverflow(el.scrollHeight > el.clientHeight + 2)
  }, [last?.key, last?.text, inCall])

  // The record: lines and work items in the order they began.
  const record = [...call.lines.map((l) => ({ at: l.at, line: l, job: undefined })), ...call.jobs.map((j) => ({ at: j.at, job: j, line: undefined }))].sort((a, b) => a.at - b.at)

  if (config.data && !config.data.live_ready) return (
    <Alert><Mic /><AlertTitle>{tr("实时对话还没准备好")}</AlertTitle><AlertDescription>{tr("这个工作区的语音服务还没配置好。请联系管理员。")}</AlertDescription></Alert>
  )
  const openCall = (c: CallRow) => navigate(`live/${encodeURIComponent(c.call_sid)}`)
  if (!inCall && sub) {
    let callSid = sub
    try { callSid = decodeURIComponent(sub) } catch { /* keep raw */ }
    const summary = recentCalls.find((c) => c.call_sid === callSid)
    return <CallDetailView callSid={callSid} summary={summary} onNewCall={() => navigate("live")} />
  }
  const controls = live || call.state === "ending" ? (
    <CallControls
      muted={call.muted}
      onMuted={call.setMuted}
      clock={mmss(secs)}
      onEnd={call.stop}
      ending={call.state === "ending"}
      className="duration-200 animate-in fade-in zoom-in-95"
    />
  ) : (
    <Button
      ref={startButton}
      size="lg"
      className="h-10 gap-2 rounded-full px-5 text-sm font-medium shadow-xs max-sm:h-11 max-sm:px-6"
      disabled={call.state === "connecting"}
      onClick={begin}
    >
      <AudioLines className="size-4" />
      {tr("开始通话")}
    </Button>
  )
  const errorNote = call.error && (
    <Alert variant="destructive" className="border-destructive/30 bg-destructive/5 px-3 py-2.5 has-data-[slot=alert-action]:pr-24 dark:bg-destructive/10">
      <TriangleAlert />
      <AlertDescription>{ERROR_TEXT[call.error]}</AlertDescription>
      <AlertAction><Button variant="outline" size="sm" onClick={begin}>{tr("重试")}</Button></AlertAction>
    </Alert>
  )
  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <TopBar slot="actions">
        {!inCall && activeView === "history" && <ListSearch value={search} onChange={setSearch} label={tr("搜索通话记录")} />}
        {inCall && (
          <Button
            variant={activeView === "transcript" ? "secondary" : "ghost"}
            size="sm"
            aria-pressed={activeView === "transcript"}
            aria-label={tr("逐字稿")}
            onClick={() => setView(activeView === "transcript" ? "voice" : "transcript")}
            className={cn(
              "h-8 gap-1.5",
              activeView === "transcript" ? "text-foreground" : "text-text-secondary hover:text-foreground",
            )}
          >
            <FileText className="size-4" />
            <span className="hidden sm:inline">{tr("逐字稿")}</span>
          </Button>
        )}
        <Button variant="secondary" size="sm" className="h-8 gap-1.5" onClick={() => setConfigOpen(true)}>
          <SlidersHorizontal className="size-4" />
          {tr("配置")}
        </Button>
      </TopBar>
      {!inCall && (
        <div className="mx-auto w-full max-w-[970px] shrink-0 px-6 pt-[3px]">
          <DetailTabs
            value={activeView}
            onValueChange={(v) => setView(v)}
            tabs={tabs}
            label={tr("实时对话")}
            variant="plain"
          />
        </div>
      )}
      {activeView === "history" ? (
        <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
          <CallHistoryList
            calls={recentCalls}
            query={search}
            loading={callsQuery.isLoading}
            error={callsQuery.isError}
            onRetry={() => void callsQuery.refetch()}
            onOpen={openCall}
          />
        </div>
      ) : activeView === "voice" ? (
      <div className={cn("mx-auto flex min-h-0 w-full max-w-[688px] flex-1 flex-col justify-center gap-3 overflow-hidden px-6 pb-4", !inCall && !callsPending && !recentCalls.length && "pb-[min(12svh,6rem)]")}>
          <div className="flex min-h-0 flex-1 flex-col items-center gap-4 pb-2 text-center">
            {/* The stage: the voice, what it is doing, the latest words, and what it is working on. */}
            <div className={cn("flex min-h-0 w-full flex-1 flex-col items-center justify-center", inCall ? "gap-4" : "gap-4")}>
              {!inCall && (
                <div className={cn("flex flex-col items-center gap-1 transition-opacity", call.state === "connecting" && "opacity-60")}>
                  <h2 className="text-base font-medium text-foreground/85">
                    {ended !== null ? tr("通话已结束") : tr("今天想聊点什么？")}
                  </h2>
                  {ended !== null && (
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {tr("本次通话时长 {0}", [mmss(ended)])}
                    </p>
                  )}
                </div>
              )}
              <div className={cn("relative flex size-44 shrink-0 items-center justify-center max-sm:size-36",
                live && !stated && "motion-safe:animate-lens-listening")}>
                <VoiceLens label={label} state={lens} />
              </div>
              {/* Shown during connecting/ending/in-call; thinking & status live here above the caption. */}
              {(inCall || call.state === "connecting") && (
                <div aria-hidden={!stated} className={cn("inline-flex h-7 max-w-[min(86vw,26rem)] items-center gap-1.5 rounded-full border border-border/70 bg-background/85 px-3 text-xs font-medium text-muted-foreground", !stated && "invisible")}>
                  {call.state === "connecting" || call.state === "ending" || (live && !call.unstable && Boolean(activeRunning)) ? (
                    <Spinner className="size-3 shrink-0" />
                  ) : (
                    <span className={cn("size-1.5 shrink-0 rounded-full", DOT[lens] ?? "bg-warning")} />
                  )}
                  <span className={cn("truncate", live && !call.unstable && Boolean(activeRunning) && "shimmer")}>
                    {call.state === "connecting" || call.state === "ending" || call.unstable
                      ? label
                      : activeRunning
                        ? thinkingText
                        : label}
                  </span>
                  {live && !call.unstable && activeRunning?.mode === "client" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="-mr-1.5 h-5 shrink-0 rounded-full px-2 text-xs text-muted-foreground hover:text-foreground"
                      disabled={!!activeRunning.deciding}
                      onClick={() => call.decide(activeRunning, "cancel")}
                    >
                      {tr("取消")}
                    </Button>
                  )}
                </div>
              )}
              {inCall && (
                <div className="flex min-h-[7.5rem] w-full max-w-[34rem] shrink-0 flex-col items-center gap-2">
                  {last && (
                    <div key={last.key} aria-live="polite" className={cn("flex w-full flex-col items-center gap-1.5 duration-300 animate-in fade-in", call.state === "ending" && "opacity-60")}>
                      <span className={cn("text-xs font-medium", last.who === "stevin" ? "text-foreground/70" : "text-muted-foreground")}>
                        {last.who === "you" ? tr("你") : last.who === "stevin" ? name : tr("系统")}
                      </span>
                      {/* Up to four full lines without clipping; longer replies scroll smoothly to the newest words with a soft top fade. */}
                      <div
                        ref={captionBox}
                        className={cn(
                          "max-h-[7.5rem] w-full overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
                          captionOverflow && "mask-t-from-80%",
                        )}
                      >
                        <p className={cn("text-base leading-7", last.who === "stevin" ? "text-foreground" : "text-muted-foreground")}>{last.text}</p>
                      </div>
                    </div>
                  )}
                </div>
              )}
              {waiting.length > 0 && (
                <div className="flex w-full max-w-[34rem] flex-col items-center gap-2.5">
                  {waiting.slice(0, 2).map((j, idx) => (
                    <ApprovalCard key={j.id} job={j} onDecide={live ? call.decide : undefined} voiceHint={idx === waiting.slice(0, 2).length - 1} muted={call.muted} />
                  ))}
                </div>
              )}
              {!inCall && (
                <div className="flex w-full max-w-[34rem] flex-col items-center gap-2.5 pt-1">
                  {controls}
                  {errorNote ? <div className="w-full">{errorNote}</div> : !callsPending && !recentCalls.length && ended === null ? (
                    <p className="text-xs text-muted-foreground">{tr("开始后会使用你的麦克风，你允许了才会开启。")}</p>
                  ) : null}
                </div>
              )}
            </div>
            {!inCall && <RecentCallsPreview calls={recentCalls} loading={callsPending} onOpen={openCall} onViewAll={() => setView("history")} />}
            {/* In a call the pill stays at the foot, where the record keeps it too. */}
            {inCall && <div className="flex w-full shrink-0 flex-col items-center gap-3 px-1 pb-2">{errorNote && <div className="w-full max-w-[34rem]">{errorNote}</div>}{controls}</div>}
          </div>
      </div>
        ) : (
          <div className="flex min-h-0 w-full flex-1 flex-col">
            {errorNote && <div className="mx-auto w-full max-w-[740px] px-6 pt-2">{errorNote}</div>}
            <MessageScrollerProvider>
              <MessageScroller className="flex-1">
                <MessageScrollerViewport>
                  <MessageScrollerContent className="mx-auto w-full max-w-[740px] gap-6 px-6 pt-4 pb-8">
                    {!record.length ? (
                      <PageEmpty description={tr("通话过程中的文字记录会显示在这里。")} />
                    ) : (
                      record.map((r) => (
                        <MessageScrollerItem key={r.job ? `j-${r.job.id}` : r.line!.key}>
                          {r.job ? (
                            <Message align="start">
                              <MessageContent>
                                <WorkItem job={r.job} onDecide={live ? call.decide : undefined} />
                              </MessageContent>
                            </Message>
                          ) : r.line ? (
                            r.line.who === "you" ? (
                              <Message align="end">
                                <MessageContent className="gap-1.5">
                                  <Bubble align="end" variant="muted">
                                    <BubbleContent className="rounded-2xl px-4 py-2.5 whitespace-pre-wrap break-words">
                                      {r.line.text}
                                    </BubbleContent>
                                  </Bubble>
                                </MessageContent>
                              </Message>
                            ) : r.line.who === "note" ? (
                              <div className="flex justify-center">
                                <span className="rounded-full bg-muted/60 px-3 py-1 text-xs text-muted-foreground">
                                  {r.line.text}
                                </span>
                              </div>
                            ) : (
                              <Message align="start">
                                <MessageContent className="gap-3">
                                  <Markdown
                                    breaks
                                    text={r.line.text}
                                    className="[&_table]:text-[13px] [&_table]:leading-5"
                                  />
                                </MessageContent>
                              </Message>
                            )
                          ) : null}
                        </MessageScrollerItem>
                      ))
                    )}
                  </MessageScrollerContent>
                </MessageScrollerViewport>
                <MessageScrollerButton aria-label={tr("回到最新")} />
              </MessageScroller>
            </MessageScrollerProvider>
            <div className="flex w-full shrink-0 justify-center px-6 pb-4 pt-2">{controls}</div>
          </div>
      )}
      <LiveConfigDialog
        open={configOpen}
        onOpenChange={setConfigOpen}
        hifi={hifi}
        onHifiChange={setHifi}
        inCall={inCall}
        phoneDisplay={config.data?.phone_display}
        phoneLine={config.data?.phone_line}
      />
    </div>
  )
}
