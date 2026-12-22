// Sessions (对话): browse, read, and search the signed-in person's own conversation history.
// Built on shadcn/ui AI Elements patterns (Message, Bubble, MessageScroller) and backed by
// Hidden_Layer_Internal PR #1171 (OLA-89):
//   GET /api/sessions?before_id&limit
//   GET /api/sessions/{session_id}/messages?before_id&limit
//   GET /api/sessions/search?q&since&limit

import * as React from "react"
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import {
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  Info,
  Link2,
  ListChecks,
  Lock,
  MessageSquare,
  Pin,
  Plus,
  Search,
  Share,
  Users,
  X,
} from "lucide-react"

import { ConversationSkeleton, DetailTabs, useListed } from "@/components/detail"
import {
  applyEarlierPage,
  commitReconciled,
  createMessageWindow,
  mergeMessagesById,
  reconcileLatestWithGapFill,
  type MessageWindow,
} from "@/lib/session-messages-window"
import { Markdown } from "@/components/markdown"
import { MenuSelect } from "@/components/menu-select"
import {
  ItemList,
  ItemRow,
  ListIcons,
  ListSearch,
  ListSkeleton,
  LoadError,
  LogoTile,
  NoMatch,
  PageEmpty,
  RowMenu,
} from "@/components/page-table"
import { TopBar } from "@/components/top-bar"
import {
  ArtifactCard,
  AssistantActions,
  FollowUpSuggestions,
  isAppChannel,
  LinkifiedText,
  ReasoningTrace,
  SessionChannelIcon,
  SessionFindBar,
  SessionInspectorPanel,
  SessionMessageRail,
  SessionReplyComposer,
  SourcesSection,
  StepsTrace,
  UserMessageActions,
  UserMessageFold,
  type SessionRailItem,
} from "@/components/session-elements"
import { Badge } from "@/components/ui/badge"
import { Bubble, BubbleContent } from "@/components/ui/bubble"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import {
  Message,
  MessageContent,
  MessageFooter,
  MessageHeader,
} from "@/components/ui/message"
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller"
import { Spinner } from "@/components/ui/spinner"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { When } from "@/components/when"
import { lang, tr } from "@/i18n"
import { ApiError } from "@/lib/api"
import { navigate, pathOf } from "@/lib/router"
import {
  appendDemoMessage,
  demoListSessions,
  demoSearchSessions,
  demoSessionMessages,
  demoSessionSummary,
  fetchSessionMessages,
  fetchSessions,
  getDemoSessionsVersion,
  getSessionTitle,
  useSessionTitle,
  isSessionPinned,
  parseSessionChannel,
  renameDemoSession,
  searchSessions,
  sessionChannelLabel,
  sessionKindLabel,
  subscribeDemoSessions,
  type SessionKind,
  type SessionListResponse,
  type SessionMessage,
  type SessionSearchHit,
  type SessionSummary,
} from "@/lib/sessions"
import { toast } from "@/lib/toast"
import { useUrlState } from "@/lib/url-state"
import { cn } from "@/lib/utils"
import { useSession, warm } from "@/session"
import { sessionMessagesPollInterval, sessionsListPollInterval } from "@/lib/polling"

const PAGE_LIMIT = 20
const MSG_LIMIT = 50
const DEMO_PAGE_LIMIT = 8
const DEMO_MSG_LIMIT = 4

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

function openSession(sessionId: string, messageId?: number) {
  navigate(`sessions/${encodeURIComponent(sessionId)}`, {
    search: messageId ? `?msg=${messageId}` : "",
  })
}

function sessionUrl(sessionId: string) {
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

function SessionsList() {
  const { live } = useSession()
  const [kindParam, setKindParam] = useUrlState("kind", "all")
  const kind: KindFilter =
    kindParam === "dm" || kindParam === "group" || kindParam === "task"
      ? kindParam
      : "all"
  const [q, setQ] = React.useState("")
  const [debouncedQ, setDebouncedQ] = React.useState("")
  const [since, setSince] = React.useState<SinceRange>("all")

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
      <TopBar slot="actions">
        <ListIcons>
          <ListSearch value={q} onChange={setQ} label={tr("搜索对话内容")} />
        </ListIcons>
        <Button aria-label={tr("新建对话")} onClick={() => navigate("new")}>
          <Plus data-icon="inline-start" className="max-sm:m-0" />
          <span className="max-sm:hidden">{tr("新建对话")}</span>
        </Button>
      </TopBar>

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
      ) : (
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
          <ListSkeleton />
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
                  media={<LogoTile>{kindIcon(summary?.kind ?? "dm")}</LogoTile>}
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
                        <SessionChannelIcon
                          channel={channel}
                          className="size-3"
                        />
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
        <ListSkeleton />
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
                    media={<LogoTile>{kindIcon(s.kind)}</LogoTile>}
                    title={<SessionTitle id={s.session_id} raw={s.title || tr("无标题对话")} />}
                    meta={
                      <span className="tabular-nums">
                        {sessionKindLabel(s.kind)}{" · "}
                        <span className="inline-flex items-center gap-1">
                          <SessionChannelIcon
                            channel={channel}
                            className="size-3"
                          />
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

function SessionDetail({ sessionId, msg }: { sessionId: string; msg: string }) {
  const { live, me } = useSession()
  const qc = useQueryClient()
  const highlightId = React.useMemo(() => {
    const num = msg ? Number(msg) : NaN
    return Number.isInteger(num) && num > 0 ? num : null
  }, [msg])
  const [activeHighlight, setActiveHighlight] = React.useState<number | null>(
    highlightId
  )
  const msgRefs = React.useRef<Record<number, HTMLDivElement | null>>({})

  const [demoPages, setDemoPages] = React.useState(() => {
    const initial = demoSessionMessages(
      sessionId,
      null,
      DEMO_MSG_LIMIT,
      highlightId
    )
    return initial ? [initial] : []
  })
  const [liveDraft, setLiveDraft] = React.useState<SessionMessage | null>(null)
  const [inspectorOpen, setInspectorOpen] = React.useState(false)
  const [findOpen, setFindOpen] = React.useState(false)
  const [findQuery, setFindQuery] = React.useState("")
  const [findIndex, setFindIndex] = React.useState(0)
  const [activeRailId, setActiveRailId] = React.useState<number | null>(null)
  const [editingTitle, setEditingTitle] = React.useState(false)
  const [titleDraft, setTitleDraft] = React.useState("")
  const titleInputRef = React.useRef<HTMLInputElement>(null)
  const timersRef = React.useRef<number[]>([])
  const metaVersion = React.useSyncExternalStore(
    subscribeDemoSessions,
    getDemoSessionsVersion,
    getDemoSessionsVersion
  )

  React.useEffect(() => {
    return () => {
      for (const id of timersRef.current) window.clearTimeout(id)
      timersRef.current = []
    }
  }, [])

  const runDemoTurn = React.useCallback(
    (prompt: string, skipUserAppend = false) => {
      for (const id of timersRef.current) window.clearTimeout(id)
      timersRef.current = []

      const now = new Date().toISOString()
      const userSpeaker =
        me.user.name || (lang === "en" ? "Siyuan Chen" : "陈思远")
      if (!skipUserAppend) {
        const userMsg = appendDemoMessage(sessionId, {
          role: "user",
          speaker: userSpeaker,
          text: prompt,
          truncated: false,
          created: now,
        })
        if (userMsg) {
          setDemoPages((prev) => {
            if (!prev.length) return prev
            const copy = [...prev]
            const last = copy[copy.length - 1]
            copy[copy.length - 1] = {
              ...last,
              messages: [...last.messages, userMsg],
            }
            return copy
          })
        }
      }

      const draftId = Date.now()
      const thinkingText =
        lang === "en"
          ? `Reviewing the thread context and checking workspace sources related to "${prompt.slice(0, 60)}" before drafting a structured answer.`
          : `结合当前对话上下文，检索与「${prompt.slice(0, 40)}」相关的工作区文档和近期记录，梳理出可直接执行的结论与下一步动作。`

      const runningSteps: SessionMessage["steps"] = {
        summary:
          lang === "en"
            ? "Searching workspace context…"
            : "正在检索工作区上下文…",
        running: true,
        items: [
          {
            label:
              lang === "en"
                ? "Read recent thread messages"
                : "读取当前对话上下文",
            icon: "doc",
            status: "done",
            duration: "140ms",
          },
          {
            label:
              lang === "en"
                ? "Search connected docs & records"
                : "检索已连接文档与记录",
            icon: "search",
            status: "running",
          },
        ],
      }

      setLiveDraft({
        id: draftId,
        role: "assistant",
        speaker: null,
        text: "",
        truncated: false,
        created: null,
        streaming: true,
        reasoning: { durationSec: 1, text: thinkingText, streaming: true },
        steps: runningSteps,
      })

      const fullReply =
        lang === "en"
          ? `Here is a quick synthesis for **${prompt.trim()}**:\n\n- **Key takeaway**: Checked your recent workspace context and aligned the points with the active thread.\n- **Recommended next step**: Confirm the owner and deadline so I can turn this into a follow-up task or draft.\n\nLet me know if you want me to refine any part or export it as a doc.`
          : `结合上下文，针对「**${prompt.trim()}**」整理了以下要点：\n\n- **核心结论**：已核对当前对话与工作区相关文档，信息口径一致，无新增冲突项。\n- **建议下一步**：确认负责人与时间节点后，我可以直接帮你生成跟进任务或对外回复草稿。\n\n如果需要我补充具体细节或导出成文档，直接回复即可。`

      const doneSteps: SessionMessage["steps"] = {
        summary:
          lang === "en"
            ? "Used Workspace Context, read 2 sources"
            : "已调用 工作区上下文，读取 2 份资料",
        running: false,
        items: [
          {
            label:
              lang === "en"
                ? "Read recent thread messages"
                : "读取当前对话上下文",
            icon: "doc",
            status: "done",
            duration: "140ms",
          },
          {
            label:
              lang === "en"
                ? "Search connected docs & records"
                : "检索已连接文档与记录",
            detail:
              lang === "en"
                ? "Matched 2 relevant workspace notes"
                : "命中 2 条相关工作区记录",
            icon: "search",
            status: "done",
            duration: "460ms",
          },
        ],
      }

      const t1 = window.setTimeout(() => {
        setLiveDraft((prev) =>
          prev
            ? {
                ...prev,
                reasoning: {
                  durationSec: 2,
                  text: thinkingText,
                  streaming: false,
                },
                steps: doneSteps,
              }
            : null
        )
      }, 900)
      timersRef.current.push(t1)

      const chunks = fullReply.split(/(?<=[，。；\n]| )/)
      let acc = ""
      chunks.forEach((chunk, i) => {
        const tid = window.setTimeout(
          () => {
            acc += chunk
            const isLast = i === chunks.length - 1
            if (!isLast) {
              setLiveDraft((prev) => (prev ? { ...prev, text: acc } : null))
            } else {
              const finalNow = new Date().toISOString()
              const saved = appendDemoMessage(sessionId, {
                role: "assistant",
                speaker: null,
                text: fullReply,
                truncated: false,
                created: finalNow,
                reasoning: {
                  durationSec: 2,
                  text: thinkingText,
                  streaming: false,
                },
                steps: doneSteps,
              })
              setLiveDraft(null)
              if (saved) {
                setDemoPages((prev) => {
                  if (!prev.length) return prev
                  const copy = [...prev]
                  const last = copy[copy.length - 1]
                  copy[copy.length - 1] = {
                    ...last,
                    messages: [...last.messages, saved],
                  }
                  return copy
                })
              }
            }
          },
          1050 + i * 35
        )
        timersRef.current.push(tid)
      })
    },
    [me.user.name, sessionId]
  )

  const liveInitial = useQuery({
    // A link to one message opens on the page around it; a plain open reads the newest
    // page under the key the list rows prewarm.
    queryKey:
      highlightId != null
        ? ["sessions", "messages", sessionId, "around", highlightId]
        : ["sessions", "messages", sessionId],
    queryFn: () =>
      fetchSessionMessages(
        sessionId,
        highlightId != null ? { aroundId: highlightId } : null,
        MSG_LIMIT
      ),
    enabled: live,
    refetchOnWindowFocus: true,
    // The page around a linked message is history: only the newest page polls.
    refetchInterval: (q) =>
      highlightId != null || (q.state.error && !q.state.data)
        ? false
        : sessionMessagesPollInterval(q.state.data?.messages),
  })
  const [laterLivePages, setLaterLivePages] = React.useState<
    SessionMessage[][]
  >([])
  const [liveLaterCursor, setLiveLaterCursor] = React.useState<
    number | null | undefined
  >(undefined)
  const [loadingLater, setLoadingLater] = React.useState(false)
  const [liveWindowState, setLiveWindowState] = React.useState<{
    sessionId: string
    window: MessageWindow<SessionMessage>
  }>(() => ({ sessionId, window: createMessageWindow<SessionMessage>() }))
  const liveWindow = React.useMemo(
    () => (liveWindowState.sessionId === sessionId ? liveWindowState.window : createMessageWindow<SessionMessage>()),
    [liveWindowState, sessionId],
  )
  const liveWindowRef = React.useRef<{ sessionId: string; window: MessageWindow<SessionMessage> }>(liveWindowState)
  React.useEffect(() => {
    liveWindowRef.current = { sessionId, window: liveWindow }
  }, [sessionId, liveWindow])
  const [loadingEarlier, setLoadingEarlier] = React.useState(false)
  const prependAnchorRef = React.useRef<{
    viewport: HTMLElement
    scrollHeight: number
    scrollTop: number
  } | null>(null)

  React.useEffect(() => {
    const latest = liveInitial.data
    if (!live || !latest) return
    let cancelled = false
    const current = liveWindowRef.current.sessionId === sessionId
      ? liveWindowRef.current.window
      : createMessageWindow<SessionMessage>()
    void reconcileLatestWithGapFill(
      current,
      latest,
      (beforeId) => fetchSessionMessages(sessionId, beforeId, MSG_LIMIT),
    )
      .then((next) => {
        if (cancelled) return
        setLiveWindowState((prev) => ({
          sessionId,
          window: prev.sessionId === sessionId ? commitReconciled(prev.window, next) : next,
        }))
      })
      .catch(() => {
        // Gap backfill failed transiently; next poll will retry reconciliation.
      })
    return () => {
      cancelled = true
    }
  }, [live, liveInitial.data, sessionId])

  const earlierCursor = live
    ? liveWindow.initialized
      ? liveWindow.earlierCursor
      : (liveInitial.data?.earlier_before_id ?? null)
    : (demoPages[0]?.earlier_before_id ?? null)
  const laterCursor = live
    ? liveLaterCursor !== undefined
      ? liveLaterCursor
      : (liveInitial.data?.later_after_id ?? null)
    : null

  const messages: SessionMessage[] = React.useMemo(() => {
    if (live) {
      const base = liveWindow.initialized
        ? liveWindow.messages
        : (liveInitial.data?.messages ?? [])
      const later = laterLivePages.flat()
      return later.length ? mergeMessagesById(base, later) : base
    }
    const base = demoPages.flatMap((p) => p.messages)
    return liveDraft ? [...base, liveDraft] : base
  }, [live, liveWindow, liveInitial.data, laterLivePages, demoPages, liveDraft])

  React.useLayoutEffect(() => {
    const snap = prependAnchorRef.current
    if (!snap) return
    prependAnchorRef.current = null
    const delta = snap.viewport.scrollHeight - snap.scrollHeight
    if (delta > 0) snap.viewport.scrollTop = snap.scrollTop + delta
  }, [messages])

  const targetReady = live ? !!liveInitial.data : true
  const targetMissing =
    highlightId != null &&
    targetReady &&
    !messages.some((m) => m.id === highlightId) &&
    (live
      ? liveInitial.data?.around_found !== true
      : demoPages[0]?.around_found !== true)
  const [targetNoticeClosed, setTargetNoticeClosed] = React.useState(false)

  const loadEarlier = async () => {
    if (earlierCursor == null || loadingEarlier) return
    const viewport = document.querySelector<HTMLElement>('[data-slot="message-scroller-viewport"]')
    const captureScroll = () => {
      if (viewport) {
        prependAnchorRef.current = {
          viewport,
          scrollHeight: viewport.scrollHeight,
          scrollTop: viewport.scrollTop,
        }
      }
    }
    if (!live) {
      const prev = demoSessionMessages(sessionId, earlierCursor, DEMO_MSG_LIMIT)
      if (prev) {
        captureScroll()
        setDemoPages((pages) => [prev, ...pages])
      }
      return
    }
    const targetSessionId = sessionId
    setLoadingEarlier(true)
    try {
      const res = await fetchSessionMessages(
        targetSessionId,
        earlierCursor,
        MSG_LIMIT
      )
      if (targetSessionId !== sessionId) return
      captureScroll()
      setLiveWindowState((prev) => {
        const base = prev.sessionId === targetSessionId ? prev.window : createMessageWindow<SessionMessage>()
        const next = applyEarlierPage(base, res)
        liveWindowRef.current = { sessionId: targetSessionId, window: next }
        return { sessionId: targetSessionId, window: next }
      })
    } catch {
      toast.error(tr("加载更早消息失败，请重试"))
    } finally {
      setLoadingEarlier(false)
    }
  }

  const loadLater = async () => {
    if (laterCursor == null || loadingLater) return
    setLoadingLater(true)
    try {
      const res = await fetchSessionMessages(
        sessionId,
        { afterId: laterCursor },
        MSG_LIMIT
      )
      setLaterLivePages((pages) => [...pages, res.messages])
      setLiveLaterCursor(res.later_after_id ?? null)
      // The scroller pins to the bottom when content grows there; keep the reader at
      // the first line that just arrived instead.
      const first = res.messages[0]?.id
      if (first != null)
        window.requestAnimationFrame(() =>
          window.requestAnimationFrame(() =>
            msgRefs.current[first]?.scrollIntoView({ block: "start" })
          )
        )
    } catch {
      toast.error(tr("加载更新消息失败，请重试"))
    } finally {
      setLoadingLater(false)
    }
  }

  React.useEffect(() => {
    if (!activeHighlight || !messages.some((m) => m.id === activeHighlight))
      return
    const node = msgRefs.current[activeHighlight]
    if (node) {
      node.scrollIntoView({ behavior: "smooth", block: "center" })
      const timer = window.setTimeout(() => setActiveHighlight(null), 2400)
      return () => window.clearTimeout(timer)
    }
  }, [activeHighlight, messages])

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
    const items: SessionRailItem[] = []
    for (let i = 0; i < messages.length; i++) {
      const m = messages[i]
      if (m.role !== "user") continue
      let reply: string | undefined
      for (let j = i + 1; j < messages.length; j++) {
        if (messages[j].role === "user") break
        if (messages[j].role === "assistant" && messages[j].text.trim()) {
          reply = messages[j].text.replace(/[#>*`[\]()_~]/g, " ").trim()
          break
        }
      }
      items.push({ id: m.id, prompt: m.text.trim() || tr("用户消息"), reply })
    }
    return items
  }, [messages])

  const normalizedFind = findOpen ? findQuery.trim().toLowerCase() : ""
  const findMatchIds = React.useMemo(() => {
    if (!normalizedFind) return []
    return messages
      .filter((m) => m.text.toLowerCase().includes(normalizedFind))
      .map((m) => m.id)
  }, [messages, normalizedFind])

  const safeFindIndex =
    findMatchIds.length > 0 ? findIndex % findMatchIds.length : 0
  const activeFindId =
    findMatchIds.length > 0 ? findMatchIds[safeFindIndex] : null

  React.useEffect(() => {
    if (activeFindId == null) return
    msgRefs.current[activeFindId]?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    })
  }, [activeFindId])

  const stepFind = React.useCallback(
    (delta: -1 | 1) => {
      if (findMatchIds.length === 0) return
      setFindIndex(
        (prev) => (prev + delta + findMatchIds.length) % findMatchIds.length
      )
    },
    [findMatchIds.length]
  )

  const updateActiveRailFromScroll = React.useCallback(
    (viewport: HTMLDivElement) => {
      if (railItems.length < 2) return
      const vpRect = viewport.getBoundingClientRect()
      const anchorY = vpRect.top + Math.min(180, vpRect.height * 0.35)
      let bestId = railItems[0].id
      let bestDist = Infinity
      for (const item of railItems) {
        const el = msgRefs.current[item.id]
        if (!el) continue
        const top = el.getBoundingClientRect().top
        const dist = Math.abs(top - anchorY)
        if (top <= anchorY + 24 && dist < bestDist) {
          bestDist = dist
          bestId = item.id
        } else if (bestDist === Infinity && dist < bestDist) {
          bestId = item.id
        }
      }
      setActiveRailId((prev) => (prev === bestId ? prev : bestId))
    },
    [railItems]
  )

  const scrollMessageToTop = React.useCallback((id: number) => {
    msgRefs.current[id]?.scrollIntoView({ behavior: "smooth", block: "start" })
  }, [])

  const cachedSummary = React.useMemo(() => {
    if (!live) return demoSessionSummary(sessionId)
    const fromList = qc.getQueryData<{
      pages: Array<{ sessions: SessionSummary[] }>
    }>(["sessions", "list"])
    const hitList = fromList?.pages
      .flatMap((p) => p.sessions)
      .find((s) => s.session_id === sessionId)
    if (hitList) return hitList
    const fromSidebar = qc.getQueryData<{ sessions: SessionSummary[] }>([
      "sessions",
      "sidebar",
      me.user.id,
    ])
    return fromSidebar?.sessions.find((s) => s.session_id === sessionId)
  }, [live, me.user.id, qc, sessionId])

  const taskTitle = useSessionTitle(sessionId, cachedSummary?.title || liveInitial.data?.messages.find((m) => m.role === "user")?.text.slice(0, 120) || "")
  if (live && liveInitial.error && !liveInitial.data) {
    return (
      <div className="mx-auto w-full max-w-[740px] px-6 py-8">
        <LoadError
          title={
            liveInitial.error instanceof ApiError &&
            liveInitial.error.status === 404
              ? tr("未找到该对话")
              : tr("对话加载失败")
          }
          error={liveInitial.error}
          retry={() => void liveInitial.refetch()}
        />
      </div>
    )
  }

  if (live && !liveInitial.data) {
    return (
      <div className="mx-auto w-full max-w-[740px] px-6 py-8">
        <ConversationSkeleton />
      </div>
    )
  }

  if (!live && demoPages.length === 0) {
    return (
      <div className="mx-auto w-full max-w-[740px] px-6 py-8">
        <PageEmpty
          title={tr("未找到该对话")}
          description={tr("该对话不存在，或不在你的可见范围内。")}
        />
      </div>
    )
  }

  const kind: SessionKind =
    cachedSummary?.kind ??
    (sessionId.startsWith("grp:")
      ? "group"
      : sessionId.includes(":task:")
        ? "task"
        : sessionId.startsWith("dm:")
          ? "dm"
          : "other")
  const channel = parseSessionChannel(sessionId)
  const firstUserMsg = messages.find((m) => m.role === "user")
  void metaVersion
  const pinned = isSessionPinned(sessionId)
  const rawTitle =
    cachedSummary?.title || firstUserMsg?.text.slice(0, 120) || tr("无标题对话")
  const title = taskTitle || getSessionTitle(sessionId, rawTitle)
  const firstAt = cachedSummary?.first_at ?? messages[0]?.created ?? null
  const lastAt =
    cachedSummary?.last_at ?? messages[messages.length - 1]?.created ?? null
  const messageCount = cachedSummary?.message_count ?? messages.length
  const myDisplayName = me.user.name || me.user.email || tr("你")

  const startInlineRename = () => {
    if (live) {
      toast.info(tr("这条对话为只读，无法重命名。"))
      return
    }
    setTitleDraft(title)
    setEditingTitle(true)
    window.requestAnimationFrame(() => {
      titleInputRef.current?.focus()
      titleInputRef.current?.select()
    })
  }

  const commitInlineRename = () => {
    setEditingTitle(false)
    const next = titleDraft.trim()
    if (!next || next === title) return
    if (renameDemoSession(sessionId, next)) {
      toast.success(tr("已更新对话标题"))
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-row">
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar: clickable inline-rename title + separate action dropdown + right-side share & inspector toggle */}
        <TopBar slot="title">
          <div className="-ml-1.5 flex max-w-[min(54vw,30rem)] items-center gap-0.5">
            {editingTitle ? (
              <Input
                ref={titleInputRef}
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={commitInlineRename}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                    e.preventDefault()
                    commitInlineRename()
                  } else if (e.key === "Escape") {
                    e.preventDefault()
                    setEditingTitle(false)
                  }
                }}
                aria-label={tr("重命名对话")}
                className="h-8 w-[min(46vw,24rem)] px-2 text-sm font-medium"
              />
            ) : (
              <button
                type="button"
                onClick={startInlineRename}
                title={live ? title : tr("点击重命名")}
                className="flex h-8 min-w-0 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
              >
                {isAppChannel(channel) && (
                  <SessionChannelIcon channel={channel} className="size-4" />
                )}
                {pinned && (
                  <Pin className="size-3.5 shrink-0 text-muted-foreground" />
                )}
                <span className="truncate">{title}</span>
              </button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={tr("更多选项")}
                  className="size-7 shrink-0 rounded-lg text-muted-foreground hover:text-foreground data-[state=open]:bg-accent data-[state=open]:text-foreground"
                >
                  <ChevronDown className="size-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-44">
                <DropdownMenuItem
                  onSelect={() =>
                    copyText(window.location.href, tr("已复制链接"))
                  }
                >
                  <Share />
                  <span>{tr("复制对话链接")}</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => copyText(sessionId, tr("已复制会话 ID"))}
                >
                  <Copy />
                  <span>{tr("复制会话 ID")}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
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
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={tr("复制对话链接")}
                  onClick={() => copyText(window.location.href, tr("已复制链接"))}
                >
                  <Share />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{tr("复制对话链接")}</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant={inspectorOpen ? "secondary" : "ghost"}
                  size="icon"
                  aria-label={tr("会话详情面板")}
                  aria-pressed={inspectorOpen}
                  onClick={() => setInspectorOpen((v) => !v)}
                  className="hidden lg:inline-flex"
                >
                  <ListChecks />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{tr("会话详情面板")}</TooltipContent>
            </Tooltip>
          </ListIcons>
        </TopBar>

        {/* Main conversation thread using shadcn AI Elements: MessageScroller + Message + Bubble */}
        <MessageScrollerProvider>
          <MessageScroller className="flex-1">
            {findOpen && (
              <SessionFindBar
                query={findQuery}
                onQueryChange={(next) => {
                  setFindQuery(next)
                  setFindIndex(0)
                }}
                matchCount={findMatchIds.length}
                activeIndex={safeFindIndex}
                onStep={stepFind}
                onClose={() => {
                  setFindOpen(false)
                  setFindQuery("")
                  setFindIndex(0)
                }}
              />
            )}
            {/* Outside the scroll: the viewport opens at the newest line, so a notice at the top
                of its content would never be seen. */}
            {targetMissing && !targetNoticeClosed && (
              <div
                role="status"
                className="mx-auto mt-2 flex w-[calc(100%-3rem)] max-w-[692px] shrink-0 items-start gap-2 rounded-md border border-border bg-muted/50 px-3 py-2 text-sm text-muted-foreground"
              >
                <span className="flex-1">
                  {tr(
                    "未找到链接指向的消息：它可能已不存在，或不在你的可见范围内。已为你显示最新消息。"
                  )}
                </span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={tr("关闭")}
                  onClick={() => setTargetNoticeClosed(true)}
                >
                  <X className="size-3.5" />
                </Button>
              </div>
            )}
            <MessageScrollerViewport
              onScroll={(e) => updateActiveRailFromScroll(e.currentTarget)}
            >
              <MessageScrollerContent className="mx-auto w-full max-w-[740px] gap-2 px-6 pt-4 pb-10">
                {earlierCursor != null && (
                  <div data-scroller-chrome="" className="flex justify-center">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void loadEarlier()}
                      disabled={loadingEarlier}
                    >
                      {loadingEarlier ? (
                        <Spinner className="size-3.5" />
                      ) : (
                        <ChevronUp className="size-3.5" />
                      )}
                      {tr("加载更早的消息")}
                    </Button>
                  </div>
                )}

                {messages.length === 0 ? (
                  <p className="py-12 text-center text-sm text-muted-foreground">
                    {tr("该对话暂无可显示的消息")}
                  </p>
                ) : (
                  messages.map((m, index) => {
                    const isAssistant = m.role === "assistant"
                    const speakerName = m.speaker || myDisplayName
                    const isOtherMember =
                      !isAssistant &&
                      kind === "group" &&
                      !!m.speaker &&
                      m.speaker !== myDisplayName
                    const isHighlighted =
                      activeHighlight === m.id || activeFindId === m.id
                    const isFindMatch =
                      normalizedFind.length > 0 && findMatchIds.includes(m.id)

                    return (
                      <MessageScrollerItem key={m.id}>
                        <div
                          ref={(el) => {
                            msgRefs.current[m.id] = el
                          }}
                          className="flex flex-col gap-4"
                        >
                          {isAssistant ? (
                            <Message
                              align="start"
                              className={cn(
                                "rounded-xl transition-colors",
                                isHighlighted &&
                                  "bg-info-soft/40 p-3 ring-1 ring-info-border"
                              )}
                            >
                              <MessageContent className="gap-1.5">
                                {(m.reasoning || m.steps) && (
                                  <div className="flex flex-col gap-1.5">
                                    {m.reasoning && (
                                      <ReasoningTrace reasoning={m.reasoning} />
                                    )}
                                    {m.steps && <StepsTrace steps={m.steps} />}
                                  </div>
                                )}
                                {m.artifact && (
                                  <ArtifactCard artifact={m.artifact} />
                                )}
                                {m.text && (
                                  <Markdown
                                    breaks
                                    text={m.text}
                                    className="[&_table]:text-[13px] [&_table]:leading-5"
                                  />
                                )}
                                {m.sources && m.sources.length > 0 && (
                                  <SourcesSection sources={m.sources} />
                                )}
                                {!m.streaming &&
                                  m.suggestions &&
                                  m.suggestions.length > 0 && (
                                    <FollowUpSuggestions
                                      suggestions={m.suggestions}
                                      onSelect={(prompt) => {
                                        if (live) {
                                          toast.info(
                                            tr(
                                              "当前历史会话接口为只读，可前往「实时对话」发起语音或实时交流"
                                            )
                                          )
                                          return
                                        }
                                        runDemoTurn(prompt)
                                      }}
                                    />
                                  )}
                                {m.truncated && (
                                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                    <Info className="size-3.5 shrink-0" />
                                    <span>
                                      {tr("内容超过 4,000 字，已截断显示")}
                                    </span>
                                  </div>
                                )}
                                {!m.streaming && (
                                  <MessageFooter className="-mt-0.5 gap-1 px-0 opacity-0 transition-opacity group-hover/message:opacity-100 focus-within:opacity-100">
                                    <AssistantActions
                                      text={m.text}
                                      created={m.created}
                                      onRegenerate={
                                        !live && index === messages.length - 1
                                          ? () => {
                                              const lastUser = [...messages]
                                                .reverse()
                                                .find((x) => x.role === "user")
                                              if (lastUser)
                                                runDemoTurn(lastUser.text, true)
                                            }
                                          : undefined
                                      }
                                    />
                                  </MessageFooter>
                                )}
                              </MessageContent>
                            </Message>
                          ) : (
                            <Message align={isOtherMember ? "start" : "end"}>
                              <MessageContent className="gap-1">
                                {kind === "group" && (
                                  <MessageHeader
                                    className={cn(
                                      "px-1",
                                      !isOtherMember && "justify-end"
                                    )}
                                  >
                                    {speakerName}
                                  </MessageHeader>
                                )}
                                <Bubble
                                  align={isOtherMember ? "start" : "end"}
                                  variant="muted"
                                >
                                  <BubbleContent
                                    className={cn(
                                      "rounded-2xl px-4 py-2.5 whitespace-pre-wrap",
                                      isHighlighted &&
                                        "bg-info-soft/50 ring-1 ring-info-border"
                                    )}
                                  >
                                    <UserMessageFold
                                      text={m.text}
                                      forceExpanded={
                                        isFindMatch || isHighlighted
                                      }
                                    >
                                      <LinkifiedText text={m.text} />
                                    </UserMessageFold>
                                  </BubbleContent>
                                </Bubble>
                                <MessageFooter className="gap-1 px-1 opacity-0 transition-opacity group-hover/message:opacity-100 focus-within:opacity-100">
                                  <UserMessageActions
                                    text={m.text}
                                    created={m.created}
                                    onRetry={
                                      !live && !isOtherMember
                                        ? () => runDemoTurn(m.text, true)
                                        : undefined
                                    }
                                  />
                                </MessageFooter>
                              </MessageContent>
                            </Message>
                          )}
                        </div>
                      </MessageScrollerItem>
                    )
                  })
                )}

                {laterCursor != null && (
                  <div className="flex justify-center">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void loadLater()}
                      disabled={loadingLater}
                    >
                      {loadingLater ? (
                        <Spinner className="size-3.5" />
                      ) : (
                        <ChevronDown className="size-3.5" />
                      )}
                      {tr("加载更新的消息")}
                    </Button>
                  </div>
                )}
              </MessageScrollerContent>
            </MessageScrollerViewport>
            {!inspectorOpen && (
              <SessionMessageRail
                items={railItems}
                activeId={activeRailId ?? railItems[railItems.length - 1]?.id ?? null}
                onSelect={(id) => {
                  setActiveRailId(id)
                  scrollMessageToTop(id)
                }}
              />
            )}
            <MessageScrollerButton />
          </MessageScroller>
        </MessageScrollerProvider>

        <SessionReplyComposer live={live} />
      </div>

      {inspectorOpen && (
        <SessionInspectorPanel
          sessionId={sessionId}
          kind={kind}
          channel={channel}
          live={live}
          messageCount={messageCount}
          firstAt={firstAt}
          lastAt={lastAt}
          messages={messages}
          activeMessageId={
            activeRailId ?? railItems[railItems.length - 1]?.id ?? null
          }
          onJumpToMessage={(id) => {
            setActiveRailId(id)
            scrollMessageToTop(id)
          }}
          onClose={() => setInspectorOpen(false)}
        />
      )}
    </div>
  )
}
