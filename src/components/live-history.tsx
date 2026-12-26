// Past calls: the list and one call's own page.
import { ItemList, ItemRow, MAIN_LIST_PAGE_SIZE, TablePager, usePaged } from "@/components/page-table"
import { ListIcons } from "@/components/list-toolbar"
import { ListSkeleton, NoMatch, PageEmpty } from "@/components/list-states"
import { LogoTile } from "@/components/logo-tile"
import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { ChevronDown, Mic, Search, Share } from "lucide-react"
import { ConversationSkeleton, HeadIcon } from "@/components/detail"
import { Markdown } from "@/components/markdown"
import { AssistantActions, UserMessageActions } from "@/components/session-message-actions"
import { SessionFindBar, SessionMessageRail, UserMessageFold, type SessionRailItem } from "@/components/session-elements"
import { When } from "@/components/when"
import { Bubble, BubbleContent } from "@/components/ui/bubble"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { TopBar } from "@/components/top-bar"
import { Message, MessageContent, MessageFooter } from "@/components/ui/message"
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton, SkeletonGroup } from "@/components/ui/skeleton"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { tr } from "@/i18n"
import { api, errorText } from "@/lib/api"
import { toast } from "@/lib/toast"
import { cn, TAP_TARGET } from "@/lib/utils"
import { JobTrace } from "@/components/live-jobs"

// A past call as core serves it (console/routers/live.py): one row in the list, the
// read-back timeline when one is opened. Both are the operator's own calls only.
export type CallRow = { call_sid: string; started_at: string; duration_s: number | null; end_reason: string; turns: number | null; first_words: string }
type CallItem = { at: string; who: "you" | "stevin" | "job"; text?: string; job?: { id: string; title: string; state: string; result: string; request?: string } }
type CallDetail = { call_sid: string; items: CallItem[]; duration_s: number | null; end_reason: string; turns: number | null }
export const mmss = (secs: number) => `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`

export type LiveTab = "voice" | "transcript" | "history"

export function CallDetailView({ callSid, summary, onNewCall }: { callSid: string; summary?: CallRow; onNewCall: () => void }) {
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

export function RecentCallsPreview({ calls, loading, onOpen, onViewAll }: { calls: CallRow[]; loading?: boolean; onOpen: (call: CallRow) => void; onViewAll?: () => void }) {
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
            className={cn("-ml-1 inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground", TAP_TARGET)}
          >
            <ChevronDown className={cn("size-3.5 transition-transform", !expanded && "-rotate-90")} />
            <span>{tr("最近通话")}</span>
          </button>
        </CollapsibleTrigger>
        {onViewAll && <button
          type="button"
          onClick={onViewAll}
          className={cn("-mr-1.5 rounded-md px-1.5 py-0.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground", TAP_TARGET)}
        >
          {tr("查看全部")}
        </button>}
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

export function CallHistoryList({ calls, query, loading, error, onRetry, onOpen, embedded }: { embedded?: boolean; calls: CallRow[]; query: string; loading?: boolean; error?: boolean; onRetry?: () => void; onOpen: (call: CallRow) => void }) {
  const q = query.trim().toLowerCase()
  const filtered = q ? calls.filter((c) => (c.first_words || "").toLowerCase().includes(q)) : calls
  const paged = usePaged(filtered, q, MAIN_LIST_PAGE_SIZE)
  if (loading) {
    if (embedded) return <ListSkeleton media="none" meta={null} menu={false} />
    return (
      <div className="mx-auto w-full max-w-[970px] flex-1 px-6 py-2">
        <ListSkeleton rows={6} meta={null} menu={false} />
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
  const content = (
    <>
      <ItemList>
        {paged.rows.map((c) => (
          <ItemRow
            key={c.call_sid}
            onOpen={() => onOpen(c)}
            media={embedded ? null : <LogoTile><Mic /></LogoTile>}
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
    </>
  )
  if (embedded) return <div className="flex flex-col gap-3">{content}</div>
  return (
    <ScrollArea type="scroll" className="h-full min-h-0 w-full flex-1 [&_[data-slot=scroll-area-viewport]>div]:block! [&>[data-slot=scroll-area-scrollbar]]:z-20">
      <div className="mx-auto flex w-full max-w-[970px] flex-col gap-3 px-6 py-2 pb-10">
        {content}
      </div>
    </ScrollArea>
  )
}
