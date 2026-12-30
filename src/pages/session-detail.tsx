// One conversation (/sessions/<id>).
import * as React from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { ChevronDown, ChevronUp, Copy, Info, ListChecks, Pin, Search, Share, X } from "lucide-react"
import { ConversationSkeleton } from "@/components/detail"
import {
  applyEarlierPage,
  commitReconciled,
  createMessageWindow,
  mergeMessagesById,
  reconcileLatestWithGapFill,
  type MessageWindow,
} from "@/lib/session-messages-window"
import { Markdown } from "@/components/markdown"
import { ListIcons } from "@/components/list-toolbar"
import { LoadError, PageEmpty } from "@/components/list-states"
import { TopBar } from "@/components/top-bar"
import { ArtifactCard, FollowUpSuggestions, LinkifiedText, ReasoningTrace, SourcesSection, StepsTrace } from "@/components/session-message-parts"
import { AssistantActions, UserMessageActions } from "@/components/session-message-actions"
import { isAppChannel, SessionChannelIcon, SessionFindBar, SessionMessageRail, UserMessageFold, type SessionRailItem } from "@/components/session-elements"
import { ApprovalCard } from "@/components/pending-approvals"
import { SessionInspectorPanel } from "@/components/session-inspector"
import { SessionReplyComposer } from "@/components/session-composer"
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
import { lang, tr } from "@/i18n"
import { ApiError } from "@/lib/api"
import { appendDemoMessage, demoSessionMessages, demoSessionSummary, fetchSessionMessages, getDemoSessionsVersion, getSessionTitle, isSessionPinned, parseSessionChannel, renameDemoSession, subscribeDemoSessions, type SessionKind, type SessionMessage, type SessionSummary } from "@/lib/sessions"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"
import { useSession } from "@/session"
import { runPollInterval, sessionMessagesPollInterval } from "@/lib/polling"
import { copyText } from "@/lib/copy-text"

export const MSG_LIMIT = 50
const DEMO_MSG_LIMIT = 4

export function SessionDetail({ sessionId, msg }: { sessionId: string; msg: string }) {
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
    const initial = demoSessionMessages(sessionId, null, DEMO_MSG_LIMIT, highlightId)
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
        me.user.name || me.user.email || tr("账号")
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
    [me.user.name, me.user.email, sessionId]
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
        : runPollInterval(q.state.data?.run_status) || sessionMessagesPollInterval(q.state.data?.messages),
  })
  const [liveLaterCursor, setLiveLaterCursor] = React.useState<
    number | null | undefined
  >(undefined)
  const [loadingLater, setLoadingLater] = React.useState(false)
  const initialAtEnd = liveInitial.data?.around_found === true && liveInitial.data.later_after_id == null
  if (initialAtEnd && liveLaterCursor === undefined) setLiveLaterCursor(null)
  const followLinked = live && highlightId != null
    && (liveLaterCursor === null || (liveLaterCursor === undefined && initialAtEnd))
  const liveLinkedLatest = useQuery({
    queryKey: ["sessions", "messages", sessionId],
    queryFn: () => fetchSessionMessages(sessionId, null, MSG_LIMIT),
    enabled: followLinked,
    refetchOnWindowFocus: true,
    refetchInterval: followLinked ? (q) => runPollInterval(q.state.data?.run_status) || sessionMessagesPollInterval(q.state.data?.messages) || 30_000 : false,
  })
  const latestLivePage = (followLinked ? liveLinkedLatest.data : undefined) ?? liveInitial.data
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
    const latest = latestLivePage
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
  }, [live, latestLivePage, sessionId])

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
      return liveWindow.initialized
        ? liveWindow.messages
        : (liveInitial.data?.messages ?? [])
    }
    const base = demoPages.flatMap((p) => p.messages)
    return liveDraft ? [...base, liveDraft] : base
  }, [live, liveWindow, liveInitial.data, demoPages, liveDraft])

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
      setLiveWindowState((prev) => {
        const current = prev.sessionId === sessionId && prev.window.initialized
          ? prev.window
          : applyEarlierPage(createMessageWindow<SessionMessage>(), {
            messages: liveInitial.data?.messages ?? [],
            earlier_before_id: liveInitial.data?.earlier_before_id ?? null,
          })
        return { sessionId, window: { ...current, messages: mergeMessagesById(current.messages, res.messages) } }
      })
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

  const liveTitle = getSessionTitle(sessionId, liveInitial.data?.title || cachedSummary?.title || liveInitial.data?.messages.find((m) => m.role === "user")?.text.slice(0, 120) || "")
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
    (sessionId.startsWith("auto:")
      ? "automation"
      : sessionId.startsWith("grp:")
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
  const title = liveTitle || getSessionTitle(sessionId, rawTitle)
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

        {(latestLivePage?.error || !!latestLivePage?.pending_approvals?.length) && (
          <div className="mx-auto flex max-h-[45svh] w-full max-w-[740px] shrink-0 flex-col gap-3 overflow-y-auto px-6 pb-3">
            {latestLivePage.error && <p className="text-sm [overflow-wrap:anywhere] text-destructive">{latestLivePage.error}</p>}
            {latestLivePage.pending_approvals?.map((a) => <ApprovalCard key={a.approval_id} approval={a} />)}
          </div>
        )}
        {kind !== "automation" && <SessionReplyComposer live={live} />}
      </div>

      {inspectorOpen && (
        <SessionInspectorPanel
          sessionId={sessionId}
          kind={kind}
          channel={channel}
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
