// Collapsible "最近对话" (Recents) list in the sidebar, backed by GET /api/sessions
// (or demoListSessions in demo mode) with filter/sort menu, session actions, and "查看全部" link.

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import {
  Check,
  ChevronDown,
  Ellipsis,
  ListFilter,
  MessageSquare,
  Pin,
  Search,
} from "lucide-react"

import { intent } from "@/components/page-table"
import {
  isAppChannel,
  SessionChannelIcon,
} from "@/components/session-elements"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Skeleton, SkeletonGroup } from "@/components/ui/skeleton"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { tr } from "@/i18n"
import { pathOf } from "@/lib/router"
import { isSigningOut, logoutGeneration } from "@/lib/auth-api"
import { sessionsListPollInterval } from "@/lib/polling"
import { readCachedSidebarSessions, writeCachedSidebarSessionsIfFresh } from "@/lib/sessions-cache"
import {
  demoListSessions,
  fetchSessionMessages,
  fetchSessions,
  getDemoSessionsVersion,
  useSessionTitle,
  isSessionPinned,
  isVoiceChannel,
  parseSessionChannel,
  sessionKindLabel,
  subscribeDemoSessions,
  type SessionKind,
  type SessionSummary,
} from "@/lib/sessions"
import { toast } from "@/lib/toast"
import { when } from "@/lib/time"
import { cn } from "@/lib/utils"
import { useSession, warm } from "@/session"

const SIDEBAR_LIMIT = 20

type KindFilter = "all" | "voice" | SessionKind
type SortMode = "activity" | "messages"

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

function sessionHref(sessionId: string) {
  return pathOf(`sessions/${encodeURIComponent(sessionId)}`)
}

function copyText(value: string, done: string) {
  void (async () => {
    try {
      await navigator.clipboard.writeText(value)
      toast.success(done)
    } catch {
      toast.error(tr("复制失败，请重试"))
    }
  })()
}

function SidebarSessionItem({
  session,
  isActive,
  live,
}: {
  session: SessionSummary
  isActive: boolean
  live: boolean
}) {
  const pinned = isSessionPinned(session.session_id)
  const title = useSessionTitle(session.session_id, session.title || tr("无标题对话"))
  const channel = parseSessionChannel(session.session_id)
  const href = sessionHref(session.session_id)
  const dateLabel = when(session.last_at ?? session.first_at, "")

  const labelRef = React.useRef<HTMLSpanElement | null>(null)
  const observerRef = React.useRef<ResizeObserver | null>(null)
  const [truncated, setTruncated] = React.useState(false)

  const measure = React.useCallback((el: HTMLSpanElement | null) => {
    const next = el ? el.scrollWidth > el.clientWidth : false
    setTruncated((prev) => (prev === next ? prev : next))
  }, [])

  const setLabelRef = React.useCallback(
    (node: HTMLSpanElement | null) => {
      observerRef.current?.disconnect()
      observerRef.current = null
      labelRef.current = node
      if (!node) {
        measure(null)
        return
      }
      measure(node)
      if (typeof ResizeObserver !== "undefined") {
        const ro = new ResizeObserver(() => measure(node))
        ro.observe(node)
        observerRef.current = ro
      }
    },
    [measure],
  )

  React.useLayoutEffect(() => {
    measure(labelRef.current)
  }, [measure, title])

  const button = (
    <SidebarMenuButton
      asChild
      isActive={isActive}
      className="h-8 gap-1.5 rounded-lg px-2.5 group-has-data-[sidebar=menu-action]/menu-item:pr-2.5 text-sm font-normal text-text-secondary transition-none hover:bg-sidebar-accent hover:text-foreground group-hover/menu-item:pr-8! group-has-[[data-slot=dropdown-menu-trigger][data-state=open]]/menu-item:pr-8! data-active:bg-sidebar-accent data-active:text-foreground data-active:hover:bg-sidebar-accent"
    >
      <a
        href={href}
        {...intent(
          live
            ? () =>
                warm({
                  queryKey: ["sessions", "messages", session.session_id],
                  queryFn: () => fetchSessionMessages(session.session_id, null, 50),
                })
            : undefined,
        )}
      >
        {(isAppChannel(channel) || isVoiceChannel(channel)) && (
          <SessionChannelIcon
            channel={channel}
            monochrome
            className="size-3 text-muted-foreground/70"
          />
        )}
        {pinned && <Pin className="size-3 shrink-0 text-muted-foreground" />}
        <span
          ref={setLabelRef}
          className={cn(
            "block min-w-0 flex-1 overflow-hidden whitespace-nowrap",
            truncated && "[mask-image:linear-gradient(to_right,black_calc(100%-20px),transparent)]",
            "group-hover/menu-item:[mask-image:linear-gradient(to_right,black_calc(100%-24px),transparent)] group-has-[[data-slot=dropdown-menu-trigger][data-state=open]]/menu-item:[mask-image:linear-gradient(to_right,black_calc(100%-24px),transparent)]",
          )}
        >
          {title}
        </span>
      </a>
    </SidebarMenuButton>
  )

  return (
    <SidebarMenuItem className="rounded-lg has-[[data-slot=dropdown-menu-trigger][data-state=open]]:bg-sidebar-accent">
      {truncated ? (
        <Tooltip>
          <TooltipTrigger asChild>{button}</TooltipTrigger>
          <TooltipContent
            side="right"
            sideOffset={14}
            className="flex max-w-[260px] flex-col items-start gap-1.5 rounded-xl border border-border/80 bg-popover px-3.5 py-2.5 text-left text-popover-foreground shadow-md"
          >
            <span className="whitespace-normal break-words text-[13px] leading-snug font-normal text-foreground">
              {title}
            </span>
            {dateLabel && (
              <span className="text-xs leading-none text-muted-foreground tabular-nums">
                {dateLabel}
              </span>
            )}
          </TooltipContent>
        </Tooltip>
      ) : (
        button
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <SidebarMenuAction
            aria-label={tr("更多选项")}
            className="top-1/2! right-1 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-none hover:bg-foreground/10 hover:text-foreground focus-visible:opacity-100 group-hover/menu-item:opacity-100 data-[state=open]:bg-foreground/15 data-[state=open]:text-foreground data-[state=open]:opacity-100 md:opacity-0"
          >
            <Ellipsis className="size-4" />
          </SidebarMenuAction>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="bottom" align="end" className="w-40">
          <DropdownMenuItem
            onSelect={() =>
              copyText(`${window.location.origin}${href}`, tr("已复制链接"))
            }
          >
            <span>{tr("复制链接")}</span>
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => copyText(session.session_id, tr("已复制会话 ID"))}
          >
            <span>{tr("复制会话 ID")}</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </SidebarMenuItem>
  )
}

export function SidebarSessions({
  route,
  activeSessionId,
  navIconClass,
}: {
  route: string
  activeSessionId?: string
  navIconClass: string
}) {
  const { me, live, visible } = useSession()
  const [open, setOpen] = React.useState(true)
  const [kindFilter, setKindFilter] = React.useState<KindFilter>("all")
  const [sortMode, setSortMode] = React.useState<SortMode>("activity")
  const canSee = visible("sessions")
  const userId = me.user.id
  const activeUserIdRef = React.useRef(userId)
  React.useEffect(() => { activeUserIdRef.current = userId }, [userId])

  const cached = React.useMemo(
    () => (live && canSee ? readCachedSidebarSessions(userId, logoutGeneration()) : undefined),
    [live, canSee, userId],
  )

  const liveQuery = useQuery({
    queryKey: ["sessions", "sidebar", userId],
    queryFn: async () => {
      const startedUserId = userId
      const startedGeneration = logoutGeneration()
      const data = await fetchSessions(null, SIDEBAR_LIMIT)
      if (
        !writeCachedSidebarSessionsIfFresh(
          startedUserId,
          startedGeneration,
          logoutGeneration,
          () => activeUserIdRef.current,
          isSigningOut,
          data,
        )
      ) {
        const stale = new Error("Stale sidebar sessions response")
        stale.name = "StaleSessionError"
        throw stale
      }
      return data
    },
    enabled: live && canSee && Boolean(userId),
    initialData: cached,
    initialDataUpdatedAt: cached ? 0 : undefined,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    refetchInterval: (q) => !open || (q.state.error && !q.state.data) ? false : sessionsListPollInterval(q.state.data?.sessions),
  })

  const demoVersion = React.useSyncExternalStore(
    subscribeDemoSessions,
    getDemoSessionsVersion,
    getDemoSessionsVersion,
  )

  const { rawSessions, hasMore } = React.useMemo<{
    rawSessions: SessionSummary[]
    hasMore: boolean
  }>(() => {
    void demoVersion
    if (live) {
      return {
        rawSessions: liveQuery.data?.sessions ?? [],
        hasMore: liveQuery.data?.next_before_id != null,
      }
    }
    const page = demoListSessions(null, SIDEBAR_LIMIT)
    return {
      rawSessions: page.sessions,
      hasMore: page.next_before_id != null,
    }
  }, [live, liveQuery.data, demoVersion])

  const sessions = React.useMemo(() => {
    void demoVersion
    const filtered = rawSessions.filter((s) => {
      if (kindFilter === "all") return true
      if (kindFilter === "voice") return isVoiceChannel(parseSessionChannel(s.session_id))
      return s.kind === kindFilter
    })
    return [...filtered].sort((a, b) => {
      const pinDiff = Number(isSessionPinned(b.session_id)) - Number(isSessionPinned(a.session_id))
      if (pinDiff !== 0) return pinDiff
      if (sortMode === "messages") return b.message_count - a.message_count
      return 0
    })
  }, [rawSessions, kindFilter, sortMode, demoVersion])

  if (!canSee) return null

  const decodedActive = activeSessionId ? safeDecode(activeSessionId) : undefined
  const hasFilter = kindFilter !== "all" || sortMode !== "activity"
  const isLoading = live && liveQuery.isLoading
  const isError = live && liveQuery.isError && !liveQuery.data
  const showFilterTrigger = rawSessions.length > 0 || hasFilter

  const kindLabel =
    kindFilter === "all" ? tr("全部") : kindFilter === "voice" ? tr("语音") : sessionKindLabel(kindFilter)
  const sortLabel = sortMode === "activity" ? tr("最近活跃") : tr("消息数")

  return (
    <>
      {/* Collapsed icon-only sidebar: single entry point to /sessions */}
      <SidebarGroup className="hidden px-2 pt-0 group-data-[collapsible=icon]:block">
        <SidebarGroupContent>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                asChild
                isActive={route === "sessions"}
                tooltip={tr("最近对话")}
                className={`rounded-lg px-2.5 text-text-secondary data-active:text-foreground ${navIconClass}`}
              >
                <a href={pathOf("sessions")}>
                  <MessageSquare strokeWidth={1.75} />
                  <span>{tr("最近对话")}</span>
                </a>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>

      {/* Expanded sidebar: collapsible "最近对话" section (scrolls with sidebar ScrollArea) */}
      <Collapsible
        open={open}
        onOpenChange={setOpen}
        className="group-data-[collapsible=icon]:hidden"
      >
        <SidebarGroup className="px-2 pt-2 pb-3">
          <div className="group/recents-head mb-0.5 flex h-8 items-center justify-between rounded-lg pr-1 transition-colors hover:bg-sidebar-accent/50 has-[[data-slot=dropdown-menu-trigger][data-state=open]]:bg-sidebar-accent/50">
            <SidebarGroupLabel
              asChild
              className="h-full flex-1 px-2.5 text-xs font-medium text-muted-foreground transition-colors group-hover/recents-head:text-foreground group-has-[[data-slot=dropdown-menu-trigger][data-state=open]]/recents-head:text-foreground"
            >
              <CollapsibleTrigger className="flex items-center gap-1">
                <span>{tr("最近对话")}</span>
                <ChevronDown
                  className={cn(
                    "size-3.5 transition-transform duration-150",
                    !open && "-rotate-90",
                  )}
                />
              </CollapsibleTrigger>
            </SidebarGroupLabel>

            {showFilterTrigger && (
              <div className="flex items-center gap-0.5">
                {rawSessions.length > 0 && (
                  <a
                    href={pathOf("sessions")}
                    aria-label={tr("搜索对话")}
                    title={tr("搜索对话")}
                    className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-[opacity,background-color,color] group-hover/recents-head:opacity-100 focus-visible:opacity-100 group-has-[[data-slot=dropdown-menu-trigger][data-state=open]]/recents-head:opacity-100 hover:bg-foreground/10 hover:text-foreground"
                  >
                    <Search className="size-3.5" />
                  </a>
                )}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label={tr("筛选与排序")}
                      className={cn(
                        "flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground data-[state=open]:bg-foreground/15 data-[state=open]:text-foreground",
                        hasFilter
                          ? "bg-foreground/10 text-foreground opacity-100"
                          : "opacity-0 group-hover/recents-head:opacity-100 data-[state=open]:opacity-100",
                      )}
                    >
                      <ListFilter className="size-3.5" />
                    </button>
                  </DropdownMenuTrigger>
              <DropdownMenuContent
                side="right"
                align="start"
                sideOffset={8}
                className="w-56"
              >
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger className="py-1.5 [&>svg:last-child]:ml-0 [&>svg:last-child]:size-3.5 [&>svg:last-child]:text-muted-foreground">
                    <span className="flex-1">{tr("类型|对话")}</span>
                    <span className="text-sm text-muted-foreground">{kindLabel}</span>
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="w-36">
                    {(
                      [
                        { id: "all", label: tr("全部") },
                        { id: "dm", label: tr("私聊") },
                        { id: "group", label: tr("群聊|对话") },
                        { id: "task", label: tr("任务|对话") },
                        { id: "voice", label: tr("语音") },
                      ] as const
                    ).map((opt) => (
                      <DropdownMenuItem
                        key={opt.id}
                        onSelect={() => setKindFilter(opt.id)}
                        className="flex items-center justify-between gap-2"
                      >
                        <span>{opt.label}</span>
                        {kindFilter === opt.id && <Check className="size-3.5" />}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>

                <DropdownMenuSeparator />

                <DropdownMenuSub>
                  <DropdownMenuSubTrigger className="py-1.5 [&>svg:last-child]:ml-0 [&>svg:last-child]:size-3.5 [&>svg:last-child]:text-muted-foreground">
                    <span className="flex-1">{tr("排序方式")}</span>
                    <span className="text-sm text-muted-foreground">{sortLabel}</span>
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="w-36">
                    {(
                      [
                        { id: "activity", label: tr("最近活跃") },
                        { id: "messages", label: tr("消息数") },
                      ] as const
                    ).map((opt) => (
                      <DropdownMenuItem
                        key={opt.id}
                        onSelect={() => setSortMode(opt.id)}
                        className="flex items-center justify-between gap-2"
                      >
                        <span>{opt.label}</span>
                        {sortMode === opt.id && <Check className="size-3.5" />}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>

                {hasFilter && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="py-1.5"
                      onSelect={() => {
                        setKindFilter("all")
                        setSortMode("activity")
                      }}
                    >
                      {tr("重置筛选")}
                    </DropdownMenuItem>
                  </>
                )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            )}
          </div>

          <CollapsibleContent>
            <SidebarGroupContent>
              <SidebarMenu className="gap-0.5">
                {sessions.map((s) => (
                  <SidebarSessionItem
                    key={s.session_id}
                    session={s}
                    isActive={route === "sessions" && decodedActive === s.session_id}
                    live={live}
                  />
                ))}
                {isLoading ? (
                  <SkeletonGroup aria-label={tr("加载中")} className="flex flex-col gap-0.5">
                    {Array.from({ length: 4 }, (_, i) => (
                      <div key={i} className="flex h-8 items-center px-2.5">
                        <Skeleton className={i === 0 ? "h-3.5 w-4/5" : i === 1 ? "h-3.5 w-3/5" : i === 2 ? "h-3.5 w-2/3" : "h-3.5 w-3/4"} />
                      </div>
                    ))}
                  </SkeletonGroup>
                ) : isError ? (
                  <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs text-muted-foreground">
                    <span>{tr("加载失败")}</span>
                    <button
                      type="button"
                      onClick={() => void liveQuery.refetch()}
                      className="text-foreground/80 underline-offset-2 hover:text-foreground hover:underline"
                    >
                      {tr("重试")}
                    </button>
                  </div>
                ) : rawSessions.length === 0 ? (
                  <p className="px-2.5 py-1.5 text-xs text-muted-foreground/75">
                    {tr("暂无对话")}
                  </p>
                ) : sessions.length === 0 ? (
                  <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs text-muted-foreground">
                    <span>{tr("暂无匹配对话")}</span>
                    {hasFilter && (
                      <button
                        type="button"
                        onClick={() => {
                          setKindFilter("all")
                          setSortMode("activity")
                        }}
                        className="shrink-0 text-foreground/80 underline-offset-2 hover:text-foreground hover:underline"
                      >
                        {tr("重置筛选")}
                      </button>
                    )}
                  </div>
                ) : null}
                {hasMore && (
                  <SidebarMenuItem className="mt-1">
                    <SidebarMenuButton
                      asChild
                      className="h-8 rounded-lg px-2.5 text-xs font-medium text-muted-foreground hover:bg-sidebar-accent/50 hover:text-foreground active:bg-sidebar-accent/50"
                    >
                      <a href={visible("library") ? pathOf("library") + "?tab=chat" : pathOf("sessions")}>
                        <span>{tr("查看全部")}</span>
                      </a>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )}
              </SidebarMenu>
            </SidebarGroupContent>
          </CollapsibleContent>
        </SidebarGroup>
      </Collapsible>
    </>
  )
}
