// Sessions (对话): browse, read, and search the signed-in person's own conversation history.
// Built on shadcn/ui AI Elements patterns (Message, Bubble, MessageScroller) and backed by
// Hidden_Layer_Internal PR #1171 (OLA-89):
//   GET /api/sessions?before_id&limit
//   GET /api/sessions/{session_id}/messages?before_id&limit
//   GET /api/sessions/search?q&since&limit

import { copyText } from "@/lib/copy-text"
import * as React from "react"
import { useInfiniteQuery, useQuery } from "@tanstack/react-query"
import { CheckSquare, Eye, Link2, Lock, MessageSquare, Plus, Search, Users } from "lucide-react"
import { DetailTabs, useListed } from "@/components/detail"
import { MenuSelect } from "@/components/menu-select"
import { FilterMenu, LibraryNew, LibraryTools } from "@/components/library-tools"
import { ItemList, ItemRow, RowMenu } from "@/components/page-table"
import { ListIcons, ListSearch } from "@/components/list-toolbar"
import { ListSkeleton, LoadError, NoMatch, PageEmpty } from "@/components/list-states"
import { LogoTile } from "@/components/logo-tile"
import { TopBar } from "@/components/top-bar"
import { SessionChannelIcon } from "@/components/session-elements"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { When } from "@/components/when"
import { tr } from "@/i18n"
import { navigate, pathOf } from "@/lib/router"
import { demoListSessions, demoSearchSessions, fetchSessionMessages, fetchSessions, getDemoSessionsVersion, useSessionTitle, parseSessionChannel, searchSessions, sessionChannelLabel, sessionKindLabel, subscribeDemoSessions, type SessionKind, type SessionListResponse, type SessionSearchHit, type SessionSummary } from "@/lib/sessions"
import { useUrlState } from "@/lib/url-state"
import { useSession, warm } from "@/session"
import { sessionsListPollInterval } from "@/lib/polling"
import { MSG_LIMIT, SessionDetail } from "@/pages/session-detail"

const PAGE_LIMIT = 20
const DEMO_PAGE_LIMIT = 8

type KindFilter = "all" | "dm" | "group" | "task"
type SinceRange = "all" | "7d" | "30d" | "90d"

function SessionTitle({ id, raw }: { id: string; raw: string }) {
  return <>{useSessionTitle(id, raw)}</>
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

function kindIcon(kind: SessionKind, className?: string) {
  switch (kind) {
    case "group":
      return <Users className={className} />
    case "task":
      return <CheckSquare className={className} />
    default:
      return <MessageSquare className={className} />
  }
}

function sinceToIso(range: SinceRange): string | null {
  if (range === "all") return null
  const days = range === "7d" ? 7 : range === "30d" ? 30 : 90
  return new Date(Date.now() - days * 86_400_000).toISOString()
}

function sessionUrl(sessionId: string) {
  return pathOf(`sessions/${encodeURIComponent(sessionId)}`)
}

function HighlightedSnippet({ text, query }: { text: string; query: string }) {
  const terms = React.useMemo(
    () =>
      query
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 8)
        .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
    [query]
  )
  if (!terms.length) return <>{text}</>
  const regex = new RegExp(`(${terms.join("|")})`, "gi")
  const parts = text.split(regex)
  return (
    <>
      {parts.map((part, idx) =>
        idx % 2 === 1 ? (
          <mark
            key={idx}
            className="rounded-sm bg-info-soft px-0.5 text-foreground"
          >
            {part}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        )
      )}
    </>
  )
}

export function SessionsPage({ sub }: { sub?: string }) {
  // The linked message is part of what is open: another hit in the same session (or Back to
  // the last one) opens a fresh detail on its own window, not the one already scrolled.
  const [msg] = useUrlState("msg", "")
  if (sub) return <SessionDetail key={`${sub}?${msg}`} sessionId={safeDecode(sub)} msg={msg} />
  return <SessionsList />
}

export function SessionsList({ library = false }: { library?: boolean }) {
  const openSession = (sessionId: string, messageId?: number) => {
    navigate(`sessions/${encodeURIComponent(sessionId)}`, {
      search: messageId ? `?msg=${messageId}` : "",
      state: library ? { fromLibrary: true } : null,
    })
  }
  const { live } = useSession()
  const [kindParam, setKindParam] = useUrlState("kind", "all")
  const kind: KindFilter =
    kindParam === "dm" || kindParam === "group" || kindParam === "task"
      ? kindParam
      : "all"
  const [q, setQ] = useUrlState("q", "")
  const [debouncedQ, setDebouncedQ] = React.useState("")
  const [since, setSince] = useUrlState<SinceRange>("since", "all", ["all", "7d", "30d", "90d"])

  React.useEffect(() => {
    const trimmed = q.trim()
    if (!trimmed) return
    const timer = window.setTimeout(
      () => setDebouncedQ(trimmed),
      live ? 250 : 80
    )
    return () => window.clearTimeout(timer)
  }, [q, live])
  const effectiveQ = q.trim() ? debouncedQ : ""

  const demoVersion = React.useSyncExternalStore(
    subscribeDemoSessions,
    getDemoSessionsVersion,
    getDemoSessionsVersion
  )
  const [demoExtraPages, setDemoExtraPages] = React.useState<
    SessionListResponse[]
  >([])
  const demoPages = React.useMemo(() => {
    void demoVersion
    return [demoListSessions(null, DEMO_PAGE_LIMIT), ...demoExtraPages]
  }, [demoVersion, demoExtraPages])
  const demoSessions = React.useMemo(
    () => demoPages.flatMap((p) => p.sessions),
    [demoPages]
  )
  const demoNextCursor = demoPages[demoPages.length - 1]?.next_before_id ?? null

  const liveList = useInfiniteQuery({
    queryKey: ["sessions", "list"],
    queryFn: ({ pageParam }) => fetchSessions(pageParam, PAGE_LIMIT),
    initialPageParam: null as number | null,
    getNextPageParam: (lastPage) => lastPage.next_before_id ?? undefined,
    enabled: live,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    refetchInterval: (q) => {
      if (q.state.error && !q.state.data) return false
      return sessionsListPollInterval(q.state.data?.pages[0]?.sessions)
    },
  })

  const allSessions: SessionSummary[] = React.useMemo(
    () =>
      live
        ? (liveList.data?.pages.flatMap((p) => p.sessions) ?? [])
        : demoSessions,
    [live, liveList.data, demoSessions]
  )

  const sessionMap = React.useMemo(
    () => new Map(allSessions.map((s) => [s.session_id, s])),
    [allSessions]
  )

  const searching = effectiveQ.length > 0
  const sinceIso = React.useMemo(() => sinceToIso(since), [since])

  const liveSearch = useQuery({
    queryKey: ["sessions", "search", effectiveQ, since],
    queryFn: () => searchSessions(effectiveQ, sinceIso, 30),
    enabled: live && searching,
  })

  const demoHits: SessionSearchHit[] = React.useMemo(
    () =>
      !live && searching
        ? demoSearchSessions(effectiveQ, sinceIso, 30).hits
        : [],
    [live, searching, effectiveQ, sinceIso]
  )

  const searchHits = live ? (liveSearch.data?.hits ?? []) : demoHits

  const filteredSessions = React.useMemo(
    () =>
      kind === "all" ? allSessions : allSessions.filter((s) => s.kind === kind),
    [allSessions, kind]
  )

  useListed(
    "sessions",
    filteredSessions.map((s) => sessionUrl(s.session_id))
  )

  const hasMore = live ? liveList.hasNextPage : demoNextCursor !== null
  const loadingMore = live ? liveList.isFetchingNextPage : false
  const loadMore = React.useCallback(() => {
    if (live) {
      if (liveList.hasNextPage && !liveList.isFetchingNextPage) {
        void liveList.fetchNextPage()
      }
    } else if (demoNextCursor !== null) {
      setDemoExtraPages((prev) => [
        ...prev,
        demoListSessions(demoNextCursor, DEMO_PAGE_LIMIT),
      ])
    }
  }, [live, liveList, demoNextCursor])

  const sentinelRef = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    const el = sentinelRef.current
    if (!el || !hasMore || loadingMore || searching) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          loadMore()
        }
      },
      { rootMargin: "200px 0px" }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [hasMore, loadingMore, searching, loadMore])

  if (live && liveList.error && !liveList.data) {
    return (
      <LoadError
        title={tr("对话加载失败")}
        error={liveList.error}
        retry={() => void liveList.refetch()}
      />
    )
  }

  const loadingList = live && !liveList.data

  const sinceOptions = [
    { value: "all", label: tr("全部时间") },
    { value: "7d", label: tr("近 7 天") },
    { value: "30d", label: tr("近 30 天") },
    { value: "90d", label: tr("近 90 天") },
  ]

  const kindTabs: { id: KindFilter; label: string }[] = [
    { id: "all", label: tr("全部") },
    { id: "dm", label: tr("私聊") },
    { id: "group", label: tr("群聊|对话") },
    { id: "task", label: tr("任务|对话") },
  ]

  return (
    <div className="flex flex-col gap-4">
      {library ? (
        <LibraryTools>
          {!searching && <FilterMenu label={tr("对话分类")} value={kind} onValueChange={setKindParam}
            options={kindTabs.map(({ id, label }) => ({ value: id, label, ...(id === "all" ? { short: tr("类型") } : {}) }))} />}
          <LibraryNew />
        </LibraryTools>
      ) : (
        <TopBar slot="actions">
          <ListIcons>
            <ListSearch value={q} onChange={setQ} label={tr("搜索对话内容")} />
          </ListIcons>
          <Button aria-label={tr("新建对话")} onClick={() => navigate("new")}>
            <Plus data-icon="inline-start" className="max-sm:m-0" />
            <span className="max-sm:hidden">{tr("新建对话")}</span>
          </Button>
        </TopBar>
      )}

      {searching ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-2.5">
          <span className="flex items-center gap-2 text-sm text-muted-foreground">
            <Search className="size-4 shrink-0" />
            <span>
              {live && liveSearch.isFetching
                ? tr("正在搜索…")
                : searchHits.length === 30
                  ? tr("显示前 30 条相关消息")
                  : tr("找到 {0} 条相关消息", [searchHits.length])}
            </span>
          </span>
          <MenuSelect
            label={tr("时间范围")}
            value={since}
            onValueChange={(v) => setSince(v as SinceRange)}
            options={sinceOptions}
            className="h-8 w-auto min-w-[6.5rem]"
          />
        </div>
      ) : library ? null : (
        <DetailTabs
          value={kind}
          onValueChange={(v) => setKindParam(v === "all" ? "" : v)}
          label={tr("对话分类")}
          tabs={kindTabs}
        />
      )}

      {searching ? (
        live && liveSearch.error ? (
          <LoadError
            title={tr("搜索失败")}
            error={liveSearch.error}
            retry={() => void liveSearch.refetch()}
          />
        ) : live && liveSearch.isLoading ? (
          <ListSkeleton media={library ? "none" : "tile"} />
        ) : searchHits.length > 0 ? (
          <ItemList>
            {searchHits.map((hit) => {
              const summary = sessionMap.get(hit.session_id)
              const channel = parseSessionChannel(hit.session_id)
              const speakerLabel =
                hit.role === "assistant" ? "Stevin" : hit.speaker || tr("你")
              return (
                <ItemRow
                  key={`${hit.session_id}-${hit.message_id}`}
                  onOpen={() => openSession(hit.session_id, hit.message_id)}
                  media={library ? null : <LogoTile>{kindIcon(summary?.kind ?? "dm")}</LogoTile>}
                  title={
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate"><SessionTitle id={hit.session_id} raw={summary?.title || tr("无标题对话")} /></span>
                      <Badge
                        variant="secondary"
                        className="shrink-0 font-normal"
                      >
                        {speakerLabel}
                      </Badge>
                      {hit.matched > 1 && (
                        <span className="shrink-0 text-xs font-normal text-muted-foreground tabular-nums">
                          {tr("命中 {0} 词", [hit.matched])}
                        </span>
                      )}
                    </span>
                  }
                  meta={
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="min-w-0 truncate text-text-secondary">
                        <HighlightedSnippet
                          text={hit.snippet}
                          query={effectiveQ}
                        />
                      </span>
                      <span aria-hidden="true" className="shrink-0">
                        ·
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1">
                        {!library && <SessionChannelIcon channel={channel} className="size-3" />}
                        {sessionChannelLabel(channel)}
                      </span>
                      <span aria-hidden="true" className="shrink-0">
                        ·
                      </span>
                      <When
                        value={hit.created}
                        className="shrink-0 tabular-nums"
                      />
                    </span>
                  }
                  menu={
                    <RowMenu
                      items={[
                        {
                          label: tr("查看对话"),
                          icon: Eye,
                          onSelect: () =>
                            openSession(hit.session_id, hit.message_id),
                        },
                        {
                          label: tr("复制链接"),
                          icon: Link2,
                          onSelect: () =>
                            copyText(
                              `${window.location.origin}${sessionUrl(hit.session_id)}?msg=${hit.message_id}`,
                              tr("已复制链接")
                            ),
                        },
                      ]}
                    />
                  }
                />
              )
            })}
          </ItemList>
        ) : (
          <NoMatch>{tr("没有与「{0}」匹配的对话消息", [effectiveQ])}</NoMatch>
        )
      ) : loadingList ? (
        <ListSkeleton media={library ? "none" : "tile"} />
      ) : allSessions.length === 0 ? (
        <PageEmpty
          title={tr("还没有对话")}
          description={tr("你与 Stevin 的对话会显示在这里。")}
        />
      ) : filteredSessions.length === 0 && !hasMore ? (
        <NoMatch>{tr("该分类下暂无对话")}</NoMatch>
      ) : (
        <>
          {filteredSessions.length > 0 && (
            <ItemList>
              {filteredSessions.map((s) => {
                const channel = parseSessionChannel(s.session_id)
                const href = sessionUrl(s.session_id)
                return (
                  <ItemRow
                    key={s.session_id}
                    onOpen={() => openSession(s.session_id)}
                    onIntent={
                      live
                        ? () =>
                            warm({
                              queryKey: ["sessions", "messages", s.session_id],
                              queryFn: () =>
                                fetchSessionMessages(
                                  s.session_id,
                                  null,
                                  MSG_LIMIT
                                ),
                            })
                        : undefined
                    }
                    media={library ? null : <LogoTile>{kindIcon(s.kind)}</LogoTile>}
                    title={<SessionTitle id={s.session_id} raw={s.title || tr("无标题对话")} />}
                    meta={
                      <span className="tabular-nums">
                        {sessionKindLabel(s.kind)}{" · "}
                        <span className="inline-flex items-center gap-1">
                          {!library && <SessionChannelIcon channel={channel} className="size-3" />}
                          {sessionChannelLabel(channel)}
                        </span>
                        {" · "}{tr("{0} 条消息", [s.message_count])}
                        {" · "}
                        <When
                          value={s.last_at}
                          label={tr("最近活跃")}
                          className=""
                        />
                      </span>
                    }
                    menu={
                      <RowMenu
                        items={[
                          {
                            label: tr("查看对话"),
                            icon: Eye,
                            onSelect: () => openSession(s.session_id),
                          },
                          {
                            label: tr("复制链接"),
                            icon: Link2,
                            onSelect: () =>
                              copyText(
                                `${window.location.origin}${href}`,
                                tr("已复制链接")
                              ),
                          },
                        ]}
                      />
                    }
                  />
                )
              })}
            </ItemList>
          )}

          {hasMore ? (
            <div
              ref={sentinelRef}
              className="flex items-center justify-center py-4"
            >
              {loadingMore && (
                <Spinner className="size-4 text-muted-foreground" />
              )}
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Lock className="size-3.5 shrink-0" />
                <span>{tr("仅显示你本人参与过的对话")}</span>
              </span>
            </div>
          )}
        </>
      )}
    </div>
  )
}
