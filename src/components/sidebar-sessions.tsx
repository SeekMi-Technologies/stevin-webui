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
  RenameSessionDialog,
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
import { tr } from "@/i18n"
import { navigate, pathOf } from "@/lib/router"
import {
  deleteDemoSession,
  demoListSessions,
  fetchSessionMessages,
  fetchSessions,
  getDemoSessionsVersion,
  getSessionTitle,
  isSessionArchived,
  isSessionPinned,
  parseSessionChannel,
  renameDemoSession,
  sessionKindLabel,
  subscribeDemoSessions,
  toggleArchiveSession,
  togglePinSession,
  type SessionKind,
  type SessionSummary,
} from "@/lib/sessions"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"
import { useSession, warm } from "@/session"

const SIDEBAR_LIMIT = 20

type StatusFilter = "active" | "archived" | "all"
type KindFilter = "all" | SessionKind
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

export function SidebarSessions({
  route,
  activeSessionId,
  navIconClass,
}: {
  route: string
  activeSessionId?: string
  navIconClass: string
}) {
  const { live, visible } = useSession()
  const [open, setOpen] = React.useState(true)
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("active")
  const [kindFilter, setKindFilter] = React.useState<KindFilter>("all")
  const [sortMode, setSortMode] = React.useState<SortMode>("activity")
  const [renaming, setRenaming] = React.useState<{ id: string; title: string } | null>(null)
  const canSee = visible("sessions")

  const liveQuery = useQuery({
    queryKey: ["sessions", "sidebar"],
    queryFn: () => fetchSessions(null, SIDEBAR_LIMIT),
    enabled: live && canSee,
    staleTime: 30_000,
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
      const archived = isSessionArchived(s.session_id)
      if (statusFilter === "active" && archived) return false
      if (statusFilter === "archived" && !archived) return false
      if (kindFilter !== "all" && s.kind !== kindFilter) return false
      return true
    })
    return [...filtered].sort((a, b) => {
      const pinDiff = Number(isSessionPinned(b.session_id)) - Number(isSessionPinned(a.session_id))
      if (pinDiff !== 0) return pinDiff
      if (sortMode === "messages") return b.message_count - a.message_count
      return 0
    })
  }, [rawSessions, statusFilter, kindFilter, sortMode, demoVersion])

  if (!canSee) return null

  const decodedActive = activeSessionId ? safeDecode(activeSessionId) : undefined
  const hasFilter = statusFilter !== "active" || kindFilter !== "all" || sortMode !== "activity"
  const isLoading = live && liveQuery.isLoading
  const isError = live && liveQuery.isError && !liveQuery.data
  const showFilterTrigger = rawSessions.length > 0 || hasFilter

  const statusLabel =
    statusFilter === "active"
      ? tr("活跃")
      : statusFilter === "archived"
        ? tr("已归档")
        : tr("全部")
  const kindLabel = kindFilter === "all" ? tr("全部") : sessionKindLabel(kindFilter)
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
                    <span className="flex-1">{tr("状态")}</span>
                    <span className="text-sm text-muted-foreground">{statusLabel}</span>
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="w-36">
                    {(
                      [
                        { id: "active", label: tr("活跃") },
                        { id: "archived", label: tr("已归档") },
                        { id: "all", label: tr("全部") },
                      ] as const
                    ).map((opt) => (
                      <DropdownMenuItem
                        key={opt.id}
                        onSelect={() => setStatusFilter(opt.id)}
                        className="flex items-center justify-between gap-2"
                      >
                        <span>{opt.label}</span>
                        {statusFilter === opt.id && <Check className="size-3.5" />}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>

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
                        setStatusFilter("active")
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
                {sessions.map((s) => {
                  const isActive = route === "sessions" && decodedActive === s.session_id
                  const pinned = isSessionPinned(s.session_id)
                  const archived = isSessionArchived(s.session_id)
                  const title = getSessionTitle(s.session_id, s.title || tr("无标题对话"))
                  const channel = parseSessionChannel(s.session_id)
                  const href = sessionHref(s.session_id)
                  return (
                    <SidebarMenuItem
                      key={s.session_id}
                      className="rounded-lg has-[[data-slot=dropdown-menu-trigger][data-state=open]]:bg-sidebar-accent"
                    >
                      <SidebarMenuButton
                        asChild
                        isActive={isActive}
                        className="h-8 gap-1.5 rounded-lg px-2.5 group-has-data-[sidebar=menu-action]/menu-item:pr-2.5 text-sm font-normal text-text-secondary transition-none hover:bg-sidebar-accent hover:text-foreground group-hover/menu-item:pr-8! group-has-[[data-slot=dropdown-menu-trigger][data-state=open]]/menu-item:pr-8! data-active:bg-sidebar-accent data-active:text-foreground data-active:hover:bg-sidebar-accent group-hover/menu-item:[&>span:last-child]:text-clip group-has-[[data-slot=dropdown-menu-trigger][data-state=open]]/menu-item:[&>span:last-child]:text-clip"
                      >
                        <a
                          href={href}
                          title={title}
                          {...intent(
                            live
                              ? () =>
                                  warm({
                                    queryKey: ["sessions", "messages", s.session_id],
                                    queryFn: () => fetchSessionMessages(s.session_id, null, 50),
                                  })
                              : undefined,
                          )}
                        >
                          {isAppChannel(channel) && (
                            <SessionChannelIcon
                              channel={channel}
                              monochrome
                              className="size-3 text-muted-foreground/70"
                            />
                          )}
                          {pinned && <Pin className="size-3 shrink-0 text-muted-foreground" />}
                          <span className="block min-w-0 flex-1 truncate group-hover/menu-item:[mask-image:linear-gradient(to_right,black_calc(100%-22px),transparent)] group-has-[[data-slot=dropdown-menu-trigger][data-state=open]]/menu-item:[mask-image:linear-gradient(to_right,black_calc(100%-22px),transparent)]">
                            {title}
                          </span>
                        </a>
                      </SidebarMenuButton>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <SidebarMenuAction
                            aria-label={tr("更多选项")}
                            className="top-1/2! right-1 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-none hover:bg-foreground/10 hover:text-foreground focus-visible:opacity-100 group-hover/menu-item:opacity-100 data-[state=open]:bg-foreground/15 data-[state=open]:text-foreground data-[state=open]:opacity-100 md:opacity-0"
                          >
                            <Ellipsis className="size-4" />
                          </SidebarMenuAction>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent side="bottom" align="end" className="w-48">
                          <DropdownMenuItem
                            onSelect={() => {
                              if (live) {
                                toast.info(tr("线上历史会话暂为只读，暂不支持置顶"))
                                return
                              }
                              const next = togglePinSession(s.session_id)
                              toast.success(next ? tr("已置顶对话") : tr("已取消置顶"))
                            }}
                          >
                            <span>{pinned ? tr("取消置顶") : tr("置顶")}</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onSelect={() => {
                              if (live) {
                                toast.info(tr("线上历史会话暂为只读，暂不支持重命名"))
                                return
                              }
                              setRenaming({ id: s.session_id, title })
                            }}
                          >
                            <span>{tr("重命名")}</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onSelect={() =>
                              copyText(`${window.location.origin}${href}`, tr("已复制链接"))
                            }
                          >
                            <span>{tr("复制链接")}</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onSelect={() => copyText(s.session_id, tr("已复制会话 ID"))}
                          >
                            <span>{tr("复制会话 ID")}</span>
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onSelect={() => {
                              if (live) {
                                toast.info(tr("线上历史会话暂为只读，暂不支持归档"))
                                return
                              }
                              const next = toggleArchiveSession(s.session_id)
                              toast.success(next ? tr("已归档对话") : tr("已移回活跃列表"))
                            }}
                          >
                            <span>{archived ? tr("取消归档") : tr("归档")}</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            variant="destructive"
                            onSelect={() => {
                              if (live) {
                                toast.info(tr("线上历史会话暂为只读，暂不支持删除"))
                                return
                              }
                              if (deleteDemoSession(s.session_id)) {
                                toast.success(tr("已删除对话"))
                                if (isActive) navigate("sessions")
                              }
                            }}
                          >
                            <span>{tr("删除")}</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </SidebarMenuItem>
                  )
                })}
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
                    <span>
                      {statusFilter === "archived"
                        ? tr("暂无已归档对话")
                        : tr("暂无匹配对话")}
                    </span>
                    {hasFilter && (
                      <button
                        type="button"
                        onClick={() => {
                          setStatusFilter("active")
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
                      <a href={pathOf("sessions")}>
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

      <RenameSessionDialog
        open={renaming !== null}
        onOpenChange={(o) => !o && setRenaming(null)}
        initialTitle={renaming?.title ?? ""}
        onSave={(next) => {
          if (renaming && renameDemoSession(renaming.id, next)) {
            toast.success(tr("已更新对话标题"))
          }
        }}
      />
    </>
  )
}
