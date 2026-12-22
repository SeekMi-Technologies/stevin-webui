import { openSettings } from "@/lib/settings-route"
import { parseUrlList, serializeUrlList, useUrlState } from "@/lib/url-state"
import { Progress } from "@/components/ui/progress"
import { CardDescription } from "@/components/ui/card"
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowRight, Mic, BookOpen, Check, CircleAlert, CircleX, Clock, Hand, RotateCw, ChevronDown, ChevronRight, Copy, Eye, GitBranch, MessageCircle, Monitor, Plus, X, Zap } from "lucide-react"
import { toast } from "@/lib/toast"

import { Alert, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Kbd } from "@/components/ui/kbd"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Item, ItemActions, ItemContent, ItemMedia, ItemTitle } from "@/components/ui/item"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { DetailTabs, HeadStep, Panel, PanelRow, Prop } from "@/components/detail"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ActiveFilters, filterChips, OpenableTableRow, PagerBar, pageItems, FillerRows, ListFilterSort, ListIcons, ListSearch, ListTable, ListToolbar, LogoTile, NameCell, NoMatch, PageEmpty, RowMenu, TablePager, useListQuery, usePaged, MAIN_LIST_PAGE_SIZE } from "@/components/page-table"
import { Textarea } from "@/components/ui/textarea"
import { BESIDE_TEXT, TaskBadge, TaskStatusIcon } from "@/components/status"
import { MenuSelect } from "@/components/menu-select"
import { automations, checklist, library, people, STATUS_LABEL, tasks as seed, type Task } from "@/data"
import { Spinner } from "@/components/ui/spinner"
import { lang, tr } from "@/i18n"
import { Written } from "@/components/when"
import { useDraftGuard } from "@/components/draft-guard"
import { brief, dayTime } from "@/lib/time"
import { cn, ICON_LINK, TEXT_LINK } from "@/lib/utils"
import { navigate } from "@/lib/router"
import { api, ApiError, errorText } from "@/lib/api"
import { Skeleton, SkeletonGroup } from "@/components/ui/skeleton"
import { ScrollBox } from "@/components/scroll-box"
import { Markdown } from "@/components/markdown"
import { ORIGIN_LABEL, STEP_LABEL, toTask, type CoreTaskDetail, type Decision, type OnboardingStep, type TaskFilter, type TaskPage } from "@/lib/tasks"
import { useSession, warm } from "@/session"
import { typingTarget } from "@/lib/shortcuts"
import { ListSkeleton, LoadError } from "@/components/page-table"

const FILTERS: { id: TaskFilter; label: string; match: (t: Task) => boolean }[] = [
  { id: "all", label: tr("全部"), match: () => true },
  { id: "routine", label: tr("自动化"), match: (t: Task) => t.source === tr("自动化|来源") },
  { id: "review", label: tr("待审批|分类"), match: (t: Task) => t.status === "review" },
  { id: "failed", label: tr("失败"), match: (t: Task) => t.status === "failed" },
  { id: "done", label: tr("已完成"), match: (t: Task) => t.status === "done" },
]
const SOURCE_ICON: Record<string, typeof Zap> = { [ORIGIN_LABEL.agent]: MessageCircle, [tr("飞书")]: MessageCircle, [tr("控制台")]: Monitor, [tr("自动化|来源")]: Zap, [tr("实时对话")]: Mic, [tr("GitHub")]: GitBranch }
const TASK_MODEL_OPTIONS = [{ value: "default", label: tr("跟随设置") }, ...["gpt-5.1", "gpt-5.1-mini", "claude-sonnet-4.5", "deepseek-v3.2"].map((model) => ({ value: model, label: model }))]
const currentUser = people.find((member) => member.role === "owner") ?? people[0]
const RUN_AS_OPTIONS = people.map((member) => ({ value: member.email, label: member.name }))

// The status column: as wide as the longest status in each language (已完成, Needs approval), so
// every status starts on one line and the column sits against the ⋯.
const STATUS_W = lang === "en" ? "w-34" : "w-20"
const LIVE_PAGE = MAIN_LIST_PAGE_SIZE

// Neighbouring finished runs of one automation, as one row: a routine firing every few minutes
// would otherwise fill the page with its own name. Anything still asking for attention (running,
// awaiting approval, failed) stays a row of its own. 
// Unfolded, a run of them shows its latest few; the rest are in the automation's own run log.
// A run under its unfolded group: set in by 16 with its rule starting where its title does, on the
// page like every other row (no tint of its own). The link to the rest starts at the titles too.
const NESTED = "[&>td:first-child]:pl-6 bg-[length:calc(100%-4.75rem)_1px]! max-sm:bg-[length:calc(100%-3.5rem)_1px]!"
const SHOWN_RUNS = 5
const runsOf = (rows: Task[]) => rows.reduce<Task[][]>((out, t) => {
  const last = out[out.length - 1]
  if (t.automation && t.status === "done" && last?.[0].status === "done" && last[0].automation === t.automation) last.push(t)
  else out.push([t])
  return out
}, [])

// Core's ledger, read in chunks and shown a page of rows at a time: a folded run takes one row, so
// a page reads on until it has its rows (or the ledger ends). The first chunk follows the newest
// rows (polled, as core's own board does every 3 s); later chunks hold its anchor so rows don't
// slide under them.
const CHUNK = 50
// How many chunks past the first a page reads by itself before waiting for 下一页.
const AUTO_CHUNKS = 4
const TASK_FILTERS: TaskFilter[] = ["all", "routine", "review", "failed", "done"]
// Core orders the ledger by when a task was created; the sample data is listed newest first.
const TASK_SORTS = [{ value: "recent", label: tr("最近") }, { value: "oldest", label: tr("最早") }]
const STATUS_FILTERS: TaskFilter[] = ["review", "failed", "done"]
const AUTOMATION_MATCH = FILTERS.find((filter) => filter.id === "routine")!.match
// Core filters, searches and orders the ledger: a filter with no match is one request, and a
// search reaches every page. Only the first chunk counts; later ones ask for rows alone.
type TaskQuery = { filter: string; q: string; sort: string }
function useTaskFeed(asked: TaskQuery, live: boolean) {
  const filterKey = `${asked.filter}|${asked.q}|${asked.sort}`
  const [at, setAt] = useState({ filterKey, index: 0 })
  const index = at.filterKey === filterKey ? at.index : 0
  const read = (from?: { anchor: string; cursor: string }) => {
    const params = new URLSearchParams({ filter: asked.filter, limit: String(CHUNK), sort: asked.sort })
    if (asked.q) params.set("q", asked.q)
    if (from) { params.set("anchor", from.anchor); params.set("cursor", from.cursor); params.set("counts", "false") }
    return api<TaskPage>(`/api/tasks/page?${params}`)
  }
  // The first chunk alone is polled (as core's own board is, every 3 s) and alone counts.
  const head = useQuery({
    queryKey: ["tasks", "page", asked.filter, asked.q, asked.sort],
    queryFn: () => read(),
    enabled: live,
    // A first read that failed waits for 重试: polling on would wipe the error every 3 s.
    refetchInterval: (q) => q.state.error && !q.state.data ? false : 3000,
    placeholderData: keepPreviousData,
  })
  const latest = head.isPlaceholderData ? undefined : head.data
  // The first chunk as first read: the chunks after it start where it ended, so they are read
  // once and stay put under the reader while the first one follows the newest rows. Rows the
  // newest push out of the polled chunk are still in this one.
  const [held, setHeld] = useState<{ filterKey: string; page: TaskPage } | null>(null)
  let first = held?.filterKey === filterKey ? held.page : undefined
  // Nothing in common any more (a chunk's worth of new rows since): start over from the newest.
  const apart = !!first?.tasks.length && !!latest?.tasks.length
    && !latest.tasks.some((t) => first!.tasks.some((f) => f.id === t.id))
  // Hold the newest read again when the held one can no longer be trusted to continue from:
  // the newest is the whole result (nothing after it, so nothing held can be missing or stale),
  // or the held chunk was the end and the newest now goes on (task 51 arriving after exactly 50).
  const whole = !!latest && !latest.next_cursor
  const grew = !!latest?.next_cursor && !!first && !first.next_cursor
  if (latest && first !== latest && (!first || apart || whole || grew)) {
    first = latest
    setHeld({ filterKey, page: latest })
  }
  const from = first?.anchor && first.next_cursor ? { anchor: first.anchor, cursor: first.next_cursor } : null
  const tail = useInfiniteQuery({
    queryKey: ["tasks", "page", asked.filter, asked.q, asked.sort, "after", from?.anchor, from?.cursor],
    queryFn: ({ pageParam }) => read({ anchor: from!.anchor, cursor: pageParam }),
    initialPageParam: from?.cursor ?? "",
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    // Read a chunk at a time, as a page asks for it (below).
    enabled: false,
    staleTime: Infinity,
  })
  const later = tail.data?.pages
  const groups = useMemo(() => {
    if (!latest || !first) return undefined
    // A held row inside the newest read's range but missing from it no longer matches (an
    // approved task leaving 待审核): drop it rather than show it with its old status.
    const fresh = new Set(latest.tasks.map((t) => t.id))
    let shared = -1
    first.tasks.forEach((t, i) => { if (fresh.has(t.id)) shared = i })
    const kept = { ...first, tasks: first.tasks.filter((t, i) => i > shared || fresh.has(t.id)) }
    const seen = new Set<string>()
    const rows = [latest, kept, ...(later ?? [])].flatMap((c) => c.tasks).filter((t) => !seen.has(t.id) && seen.add(t.id))
    return runsOf(rows.map(toTask))
  }, [latest, first, later])
  // The last group read may go on in the next chunk, so a page is whole only with a group after it.
  // Runs of one automation fold into one group, so a page can stay short for many chunks:
  // read on by itself only a few chunks per page, then leave the rest to 下一页.
  const capped = (later?.length ?? 0) >= (index + 1) * AUTO_CHUNKS
  const short = !!groups && groups.length <= (index + 1) * LIVE_PAGE && !capped
  const hasNextPage = later ? tail.hasNextPage : !!from
  const { isFetching, fetchNextPage } = tail
  useEffect(() => {
    if (short && hasNextPage && !isFetching) void fetchNextPage()
  }, [short, hasNextPage, isFetching, fetchNextPage])
  const mine = groups?.slice(index * LIVE_PAGE, (index + 1) * LIVE_PAGE)
  const more = !!groups && (groups.length > (index + 1) * LIVE_PAGE || hasNextPage)
  return {
    data: head.data,
    // Nothing of this filter, search and order has been read yet.
    pending: live && !latest,
    rows: useMemo(() => mine?.flat(), [mine]),
    error: head.error ?? tail.error,
    retry: () => { void head.refetch(); if (later) void tail.refetch() },
    index,
    loading: short && hasNextPage,
    // The pages read so far; with more of the ledger unread the last of them may still grow.
    pages: Math.max(index + 1, Math.ceil((groups?.length ?? 0) / LIVE_PAGE)),
    unread: !!hasNextPage,
    go: (n: number) => setAt({ filterKey, index: n - 1 }),
    next: more && !(short && hasNextPage) ? () => setAt({ filterKey, index: index + 1 }) : undefined,
    previous: index > 0 ? () => setAt({ filterKey, index: index - 1 }) : undefined,
  }
}

function Part({ title, tone, children }: { title: React.ReactNode; tone?: "warning" | "destructive"; children: React.ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-2">
      <div className="flex min-h-6 items-center gap-2">
        <h3 className={cn("flex items-center gap-2 text-sm font-medium", tone === "warning" && "text-warning", tone === "destructive" && "text-destructive")}>{title}</h3>
      </div>
      {children}
    </section>
  )
}

const taskQuery = (id: string) => ({ queryKey: ["tasks", "detail", id], queryFn: () => api<CoreTaskDetail>(`/api/tasks/${encodeURIComponent(id)}`) })

function TaskSkeleton({ wholeBody = false }: { wholeBody?: boolean }) {
  return (
    wholeBody ? (
      <SkeletonGroup aria-label={tr("加载中")} className="flex min-h-0 flex-1 flex-col">
        <div className="mx-6 flex h-10 shrink-0 items-end gap-5 max-sm:mx-4">
          <Skeleton className="mb-2 h-4 w-12" />
          <Skeleton className="mb-2 h-4 w-10" />
        </div>
        <div className="grid min-w-0 flex-1 content-start items-start gap-x-10 gap-y-6 px-6 py-5 max-sm:px-4 md:grid-cols-[minmax(0,1fr)_13rem]">
          <div className="flex min-w-0 flex-col gap-6">
            <div className="flex flex-col gap-2"><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-11/12" /><Skeleton className="h-4 w-4/5" /></div>
            <div className="flex flex-col gap-2"><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-5/6" /></div>
          </div>
          <div className="flex min-w-0 flex-col gap-5 max-md:grid max-md:grid-cols-2 max-md:gap-x-10 max-md:border-t max-md:pt-5">
            {Array.from({ length: 5 }, (_, i) => <div key={i} className="flex flex-col gap-2"><Skeleton className="h-3 w-16" /><Skeleton className="h-4 w-32 max-w-full" /></div>)}
          </div>
        </div>
      </SkeletonGroup>
    ) : (
      <SkeletonGroup aria-label={tr("加载中")} className="flex flex-col gap-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-11/12" />
        <Skeleton className="h-4 w-2/3" />
      </SkeletonGroup>
    )
  )
}

function ServerPager({ index, pages, unread, go, total, previous, next }: { index: number; pages: number; unread: boolean; go: (n: number) => void; total?: number; previous?: () => void; next?: () => void }) {
  if (!previous && !next) return null
  // The same numbers as any list; pages core has not been asked for yet stand as one ellipsis
  // (the last page read is not the list's last, so it does not stand after a gap of its own).
  const items = pageItems(index + 1, pages, go)
  const gap = unread ? items.findIndex((p, i) => p === "gap" && i > items.findIndex((x) => x !== "gap" && x.active)) : -1
  // A page's rows fold runs, so they are not a range of the total: every task core matched to
  // the filters and the search, on whichever page.
  const label = total === undefined ? tr("第 {0} 页", [index + 1]) : tr("第 {0} 页，共 {1} 条", [index + 1, total])
  return <PagerBar label={label} previous={previous} next={next}
    pages={[...(gap < 0 ? items : items.slice(0, gap)), ...(unread ? ["gap" as const] : [])]} />
}

// A task's own address, the list's filters kept in it.
const showTask = (id: string, replace = false) => navigate(`activity/${encodeURIComponent(id)}`, { replace, search: location.search })

function ErrorLogBlock({ error, hasNote }: { error: string; hasNote: boolean }) {
  const [expanded, setExpanded] = useState(false)
  const [copied, setCopied] = useState(false)
  const isLong = error.length > 420 || error.split("\n").length > 8

  const handleCopy = () => {
    void (async () => {
      try {
        await navigator.clipboard.writeText(error)
        setCopied(true)
        toast.success(tr("已复制"))
        window.setTimeout(() => setCopied(false), 1800)
      } catch {
        toast.error(tr("复制失败，请重试"))
      }
    })()
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="relative overflow-hidden rounded-lg border border-destructive/20 bg-background/80">
        <div className="flex items-center justify-end border-b border-destructive/15 px-2 py-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleCopy}
            className="h-6 gap-1 rounded-md px-2 text-xs font-normal text-muted-foreground hover:text-foreground"
          >
            {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
            <span>{copied ? tr("已复制") : tr("复制")}</span>
          </Button>
        </div>
        <div className={cn("relative px-3 py-2.5", isLong && !expanded && "max-h-48 overflow-hidden")}>
          <pre className={cn("font-mono text-xs leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]", hasNote && "text-muted-foreground")}>
            {error}
          </pre>
          {isLong && !expanded && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-background/95 to-transparent" />
          )}
        </div>
      </div>
      {isLong && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setExpanded((v) => !v)}
          className="h-7 self-start px-2 text-xs text-muted-foreground hover:text-foreground"
        >
          {expanded ? tr("收起") : tr("展开全部")}
        </Button>
      )}
    </div>
  )
}

export function ActivityPage({ sub }: { sub?: string }) {
  const { live, can, visible } = useSession()
  const queries = useQueryClient()
  const [items, setItems] = useState(live ? [] : seed)
  const [legacyFilter, setLegacyFilter] = useUrlState<TaskFilter>("filter", "all", TASK_FILTERS)
  const [statusParam, setStatusParam] = useUrlState("status", "")
  const [automationsParam, setAutomationsParam] = useUrlState("automations", "0")
  const searchParams = new URLSearchParams(location.search)
  const hasStatusParam = searchParams.has("status")
  const hasAutomationsParam = searchParams.has("automations")
  const hasNewFilters = hasStatusParam || hasAutomationsParam
  const legacyStatuses = legacyFilter === "routine" || legacyFilter === "all" ? [] : [legacyFilter]
  const statuses = hasStatusParam
    ? parseUrlList(statusParam, STATUS_FILTERS)
    : hasNewFilters ? [] : legacyStatuses
  const statusKey = statuses.join(",")
  const automationsOnly = hasAutomationsParam
    ? automationsParam === "1"
    : !hasNewFilters && legacyFilter === "routine"
  const matches = useCallback((task: Task) => {
    const taskStatuses = hasStatusParam
      ? parseUrlList(statusParam, STATUS_FILTERS)
      : hasNewFilters || legacyFilter === "routine" || legacyFilter === "all" ? [] : [legacyFilter]
    const automationOnly = hasAutomationsParam
      ? automationsParam === "1"
      : !hasNewFilters && legacyFilter === "routine"
    return (taskStatuses.length === 0 || taskStatuses.includes(task.status as TaskFilter))
      && (!automationOnly || AUTOMATION_MATCH(task))
  }, [automationsParam, hasAutomationsParam, hasNewFilters, hasStatusParam, legacyFilter, statusParam])
  const migrateLegacyFilter = () => {
    if (!hasNewFilters) {
      setStatusParam(serializeUrlList(legacyStatuses, STATUS_FILTERS))
      setAutomationsParam(legacyFilter === "routine" ? "1" : "0")
    }
    setLegacyFilter("all")
  }
  const setStatuses = (values: string[]) => {
    migrateLegacyFilter()
    setStatusParam(serializeUrlList(values, STATUS_FILTERS))
  }
  const setAutomationsOnly = (checked: boolean) => {
    migrateLegacyFilter()
    setAutomationsParam(checked ? "1" : "0")
  }
  // The open task is the address's (/activity/<id>), so it can be linked to and Back closes it.
  // True while this page put it there: closing is then a step back, not a new history entry.
  const opened = useRef(false)
  const lastOpen = useRef<string | null>(null)
  const originalOpen = useRef<string | null>(null)
  useEffect(() => { if (!sub) opened.current = false }, [sub])
  // 下一条 past the page's last row (or 上一条 before its first) turns the page; the task shown
  // is then the new page's first (or last) row, once that page stands.
  const [turned, setTurned] = useState<{ from: string; by: 1 | -1 } | null>(null)
  const setOpen = (task: Task) => {
    setTurned(null)
    opened.current = true
    originalOpen.current = String(task.id)
    showTask(String(task.id))
  }
  const filterKey = `${statusKey}|${automationsOnly}`
  const tools = useListQuery(TASK_SORTS)
  const feed = useTaskFeed({
    filter: [...statuses, ...(automationsOnly ? ["routine"] : [])].join(",") || "all",
    q: tools.term,
    sort: tools.sort === "oldest" ? "oldest" : "newest",
  }, live)
  const [unfolded, setUnfolded] = useState<Set<string>>(new Set())
  const [showAllAffected, setShowAllAffected] = useState(false)
  // The tab of the task dialog, kept per task: another task opens on 概况.
  const [part, setPart] = useState<{ of: string; tab: "overview" | "goal" | "steps" } | null>(null)
  const [copiedDraft] = useState(() => {
    const draft: { title?: unknown; goal?: unknown } | undefined = history.state?.taskDraft
    return can("tasks:write") && typeof draft?.title === "string" && typeof draft?.goal === "string"
      ? { title: draft.title, goal: draft.goal }
      : null
  })
  useEffect(() => {
    if (history.state?.taskDraft) {
      const state = { ...history.state }
      delete state.taskDraft
      history.replaceState(state, "")
    }
  }, [])
  const [creating, setCreating] = useState(!!copiedDraft)
  const [goalMissing, setGoalMissing] = useState(false)
  const [taskDraft, setTaskDraft] = useState(copiedDraft ?? { title: "", goal: "" })
  const [moreOpen, setMoreOpen] = useState(!!copiedDraft?.title)
  const [model, setModel] = useState("default")
  const [runAs, setRunAs] = useState(currentUser.email)
  const [references, setReferences] = useState<string[]>([])
  const unsaved = !!(taskDraft.title.trim() || taskDraft.goal.trim()
    || model !== "default" || runAs !== currentUser.email || references.length)
  // A copy from task details is staged while Back returns to the list.
  const showCreate = creating && !sub
  const closeDraft = useCallback(() => setCreating(false), [setCreating])
  const { discard, commit } = useDraftGuard(showCreate && unsaved, undefined, closeDraft)
  const closeCreate = () => discard(closeDraft)
  const createTask = (source?: Task) => {
    setTaskDraft({ title: source?.title ?? "", goal: source?.goal ?? "" })
    setMoreOpen(!!source?.title)
    setModel("default")
    setRunAs(currentUser.email)
    setReferences([])
    setCreating(true)
  }
  const [setupOpen, setSetupOpen] = useState(true)
  const setupKey = `stevin-setup-hidden:${live ? "live" : "demo"}`
  const [skipped, setSkipped] = useState(() => { try { return localStorage.getItem(setupKey) === "1" } catch { return false } })
  const [doneOpen, setDoneOpen] = useState(false)
  useEffect(() => {
    const on = (event: KeyboardEvent) => {
      if (
        (event.key !== "n" && event.key !== "N")
        || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey
        || event.repeat || typingTarget(event.target)
        || document.querySelector('[role="dialog"], [role="alertdialog"]')
      ) return
      event.preventDefault()
      setTaskDraft({ title: "", goal: "" })
      setMoreOpen(false)
      setModel("default")
      setRunAs(currentUser.email)
      setReferences([])
      setCreating(true)
    }
    window.addEventListener("keydown", on)
    return () => window.removeEventListener("keydown", on)
  }, [])

  // Live, the status and automation filters are applied to the full ledger before paging.
  const sample = () => {
    const s = tools.q.trim().toLowerCase()
    const found = items.filter((t) => matches(t) && (!s || t.title.toLowerCase().includes(s)))
    return tools.sort === "oldest" ? found.reverse() : found
  }
  const rows = live ? feed.rows ?? [] : sample()
  const count = (f: TaskFilter) => live ? feed.data?.counts?.[f] ?? 0 : items.filter(FILTERS.find((x) => x.id === f)!.match).length
  const total = live ? feed.data?.counts?.all ?? 0 : items.length
  const clearTaskFilters = () => {
    setStatusParam("")
    setAutomationsParam("0")
    setLegacyFilter("all")
  }
  const clearNoMatch = () => { clearTaskFilters(); tools.setQ("") }
  const filterOptions = FILTERS.filter((f) => STATUS_FILTERS.includes(f.id)).map((f) => ({
    value: f.id,
    label: f.label,
    ...(!live || feed.data ? { count: count(f.id) } : {}),
  }))
  // Live pages come from the task feed, not from the address: `page` is left alone there.
  const clientPaged = usePaged(live ? [] : rows, `${filterKey}|${tools.key}`, MAIN_LIST_PAGE_SIZE)
  const paged = live ? { ...clientPaged, rows, page: 1, pages: 1, total: rows.length, start: 0, filler: 0 } : clientPaged

  const ids = rows.map((t) => String(t.id))
  const landed = turned && sub === turned.from && ids.length && !ids.includes(turned.from) ? (turned.by > 0 ? ids[0] : ids[ids.length - 1]) : null
  useEffect(() => { if (landed) showTask(landed, true) }, [landed])
  const openKey = landed ?? sub ?? null
  useEffect(() => {
    if (openKey) {
      lastOpen.current = openKey
      return
    }
    const id = lastOpen.current
    if (!id) return
    const originalId = originalOpen.current
    lastOpen.current = null
    originalOpen.current = null
    requestAnimationFrame(() => {
      const rowFor = (taskId: string) => document.querySelector(`[data-task="${CSS.escape(taskId)}"]`)
      const row = rowFor(id) ?? (originalId ? rowFor(originalId) : null)
      if (row instanceof HTMLElement) row.focus()
    })
  }, [openKey])
  // 上一条 / 下一条 in an open task: the list's rows as they stand, a folded run's among them (a
  // task opened by its link that is not on this page has neither). They replace the address,
  // so Back still closes the task.
  const at = openKey ? ids.indexOf(openKey) : -1
  const stepTo = (by: 1 | -1) => {
    const to = ids[at + by]
    if (to) return () => { setTurned(null); showTask(to, true); setShowAllAffected(false) }
    const turn = live ? (by > 0 ? feed.next : feed.previous) : undefined
    return turn && (() => { setTurned({ from: openKey!, by }); setShowAllAffected(false); turn() })
  }
  // Live, a task's body (goal, result, what waits for approval) is read when it is opened.
  const detail = useQuery({
    ...taskQuery(openKey!),
    enabled: live && !!openKey,
    refetchInterval: (q) => ["queued", "in_progress"].includes(q.state.data?.status ?? "") ? 3000 : false,
  })
  const taskOpen: Task | null = !openKey ? null
    : live ? (detail.data ? toTask(detail.data) : rows.find((t) => String(t.id) === openKey) ?? null)
    : items.find((t) => String(t.id) === openKey) ?? null

  const onboarding = useQuery({
    queryKey: ["onboarding"],
    queryFn: () => api<{ steps: OnboardingStep[] }>("/api/onboarding"),
    enabled: live,
    staleTime: 30_000,
  })
  // A first login starts the checklist at 0/6.
  const steps: { key: string; href?: string; settings?: "account" | "identities"; done: boolean }[] = live
    ? (onboarding.data?.steps ?? []).map((s) => ({ key: STEP_LABEL[s.key] ?? s.key, href: s.href, settings: s.key === "password" ? "account" as const : undefined, done: s.done }))
    : checklist
  const done = steps.filter((s) => s.done)
  const todo = steps.filter((s) => !s.done)

  const tab = part && part.of === openKey && (part.tab !== "steps" || taskOpen?.steps.length) && (part.tab !== "goal" || taskOpen?.goal) ? part.tab : "overview"
  const closeTask = () => {
    setTurned(null); setShowAllAffected(false)
    if (!sub) return
    if (opened.current) history.back()
    else navigate("activity", { search: location.search })
  }
  const decision = useMutation({
    mutationFn: ({ task, ok, remember }: { task: Task; ok: boolean; remember?: boolean }) =>
      api<Decision>(`/api/tasks/${encodeURIComponent(String(task.id))}/${ok ? "approve" : "reject"}`, { method: "POST", body: remember ? { remember: true } : {} }),
    onSuccess: (result, { task, ok }) => {
      closeTask()
      toast.success(ok ? tr("已批准 — 正在执行") : tr("已拒绝，未执行任何操作"), { description: task.title })
      if (result.warning) toast.warning(result.warning)
    },
    onError: (error) => toast.error(errorText(error)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["tasks"] }),
  })
  const decide = (task: Task, ok: boolean, remember = false) => {
    if (live) { decision.mutate({ task, ok, remember }); return }
    setItems((all) => all.map((t) => (t.id === task.id ? { ...t, status: ok ? "running" : "failed", approval: undefined } : t)))
    closeTask()
    toast.success(ok ? tr("已批准 — 正在执行") : tr("已拒绝，未执行任何操作"), { description: task.title })
  }
  const creation = useMutation({
    mutationFn: (body: { title: string; goal: string }) => api<{ id: string }>("/api/tasks", { method: "POST", body }),
    onSuccess: (_, body) => commit(() => {
      setCreating(false)
      clearTaskFilters()
      toast.success(tr("任务已启动"), { description: body.title })
    }),
    onError: (error) => toast.error(errorText(error)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["tasks"] }),
  })
  const mayCreate = can("tasks:write")
  const canDecide = (task: Task) => !live || !!(task.canApprove || task.canReject)

  return (
    <div className="flex flex-col gap-6">
      {/* Getting started, compact: where you are (a line, a slim bar and n/m), the steps left as
          links onward, the finished ones folded behind one line. Skip hides the card. */}
      {!skipped && todo.length > 0 && (
        <Collapsible open={setupOpen} onOpenChange={setSetupOpen}>
          <Card className="gap-0 py-0">
            <CardHeader className="py-4">
              <CardTitle>{tr("开始使用")}</CardTitle>
              <CardDescription>{todo.length ? tr("还有 {0} 项设置待完成，可随时继续。", [todo.length]) : tr("基础设置已完成，可以开始使用。")}</CardDescription>
              <CardAction className="flex h-5.5 items-center gap-3">
                <div className="hidden items-center gap-2 sm:flex">
                  <Progress aria-label={tr("设置进度 {0}/{1}", [done.length, steps.length])} value={(done.length / steps.length) * 100} className="h-1.5 w-20" />
                  <span className="text-xs text-muted-foreground tabular-nums">{done.length}/{steps.length}</span>
                </div>
                <Button variant="ghost" size="sm" className="text-text-secondary" onClick={() => { setSkipped(true); try { localStorage.setItem(setupKey, "1") } catch { /* private browser */ } }}>{tr("跳过")}</Button>
                <CollapsibleTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label={setupOpen ? tr("折叠") : tr("展开")}>
                    <ChevronDown className={`transition-transform ${setupOpen ? "" : "-rotate-90"}`} />
                  </Button>
                </CollapsibleTrigger>
              </CardAction>
            </CardHeader>
            <CollapsibleContent>
              <CardContent className="flex flex-col gap-1 pt-0 pb-3">
                {todo.map((s, i) => (
                  <Item key={s.key} variant="outline" size="sm" asChild className="hover:bg-foreground/[0.04]">
                    <a href={s.href ?? "#account"} onClick={s.settings ? (e) => { e.preventDefault(); openSettings(s.settings) } : undefined}>
                      <ItemMedia>
                        <span className="flex size-6 items-center justify-center rounded-full bg-primary text-xs font-medium text-primary-foreground tabular-nums">{done.length + i + 1}</span>
                      </ItemMedia>
                      <ItemContent><ItemTitle>{s.key}</ItemTitle></ItemContent>
                      <ItemActions><ChevronRight className="size-4 text-muted-foreground" /></ItemActions>
                    </a>
                  </Item>
                ))}
                {done.length > 0 && <Collapsible open={doneOpen} onOpenChange={setDoneOpen}>
                  <CollapsibleTrigger asChild>
                    <Button variant="ghost" size="sm" className="mt-1 -ml-2.5 w-fit font-normal text-muted-foreground underline-offset-4 hover:bg-transparent hover:underline focus-visible:ring-0 focus-visible:underline data-[state=open]:bg-transparent data-[state=open]:underline dark:hover:bg-transparent">
                      <Check />{tr("已完成 {0} 项", [done.length])}
                      <ChevronDown className={`transition-transform ${doneOpen ? "" : "-rotate-90"}`} />
                    </Button>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    {/* The finished steps are only a record: 28-tall lines, no gaps, flush with the card's text. */}
                    <ul className="flex flex-col">
                      {done.map((s) => (
                        <li key={s.key} className="flex h-7 items-center gap-2 text-sm text-muted-foreground">
                          <span className="flex w-4 justify-center"><Check className="size-3.5 text-success" /></span>
                          <span className="truncate line-through">{s.key}</span>
                        </li>
                      ))}
                    </ul>
                  </CollapsibleContent>
                </Collapsible>}
              </CardContent>
            </CollapsibleContent>
          </Card>
        </Collapsible>
      )}

      <div className="flex flex-col gap-3">
        {((live && !feed.data) || total > 0) && (() => {
          const taskMenus = [{
            label: tr("状态|筛选"),
            values: statuses,
            options: filterOptions,
            onValuesChange: setStatuses,
            isDefault: statuses.length === 0,
          }]
          const taskToggles = [{
            label: tr("自动化|筛选"),
            checked: automationsOnly,
            onCheckedChange: setAutomationsOnly,
          }]
          return (
            <>
              <ListToolbar loading={live && !feed.data}>
                <ListIcons>
                  <ListSearch value={tools.q} onChange={tools.setQ} label={tr("搜索任务")} />
                  <ListFilterSort
                    sort={{ label: tr("排序|成员列表"), value: tools.sort, options: TASK_SORTS, onValueChange: tools.setSort }}
                    menus={taskMenus}
                    toggles={taskToggles}
                    onClear={clearTaskFilters}
                  />
                </ListIcons>
                {mayCreate && <Tooltip>
                  <TooltipTrigger asChild>
                    <Button className="shrink-0" onClick={() => createTask()} aria-label={tr("新建任务")}><Plus data-icon="inline-start" className="max-sm:m-0" /><span className="max-sm:hidden">{tr("新建|任务")}</span></Button>
                  </TooltipTrigger>
                  <TooltipContent className="flex items-center gap-2">{tr("新建任务")}<Kbd>N</Kbd></TooltipContent>
                </Tooltip>}
              </ListToolbar>
              <ActiveFilters items={filterChips(taskMenus, taskToggles)} onClearAll={clearTaskFilters} />
            </>
          )
        })()}

        {/* No task yet (a first login): all filter counts are 0, with the introduction below. */}
        {live && feed.error && feed.data && (
          <div role="status" className="flex items-center gap-2 rounded-lg bg-warning-soft px-3 py-1.5 text-sm text-warning">
            <CircleAlert className="size-4 shrink-0" />{tr("刷新失败，当前显示的是上次加载的数据，恢复连接后将自动更新。")}
            <Button variant="ghost" size="sm" className="ml-auto" onClick={feed.retry}><RotateCw data-icon="inline-start" />{tr("重试")}</Button>
          </div>
        )}
        {live && feed.error && !feed.data ? (
          <LoadError title={tr("任务列表加载失败")} error={feed.error} retry={feed.retry} />
        ) : live && !feed.data ? (
          <ListSkeleton media="status" meta="w-14" />
        ) : total === 0 ? (
          <PageEmpty title={tr("创建第一个任务")} description={tr("告诉 Stevin 要做什么，在这里查看进度、审批和结果。")}>
          <div className="flex flex-wrap justify-center gap-2">
            {mayCreate && <Button variant="secondary" onClick={() => createTask()}><Plus data-icon="inline-start" />{tr("新建任务")}</Button>}
            {visible("live") && <Button variant="secondary" asChild><a href="/live"><Mic data-icon="inline-start" />{tr("与 Stevin 对话")}</a></Button>}
          </div>
        </PageEmpty>
        ) : live && feed.pending ? (
          <ListSkeleton media="status" meta="w-14" />
        ) : !rows.length ? (tools.searching ? (
          <NoMatch className="flex flex-col items-center gap-3">
            <span>{tr("没有与「{0}」匹配的任务", [tools.q.trim()])}</span>
            <Button variant="secondary" size="sm" onClick={clearNoMatch}>{tr("清除筛选")}</Button>
          </NoMatch>
        ) : (
          <PageEmpty title={tr("此分类下没有任务")} description={tr("切换分类查看其他任务。")}>
            {(statuses.length > 0 || automationsOnly) && <Button variant="secondary" size="sm" onClick={clearTaskFilters}>{tr("清除筛选")}</Button>}
          </PageEmpty>
        )) : (
        // No column heads, as on every other list: the heads stay for screen readers. On a phone the
        // row leads with a 16px status mark instead of the 36px tile, so the rule starts under the title.
        <ListTable bare className="max-sm:[&_tbody_tr]:bg-[length:calc(100%-2.75rem)_1px]">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{tr("任务")}</TableHead>
              <TableHead className={cn("hidden sm:table-cell", STATUS_W)}>{tr("状态")}</TableHead>
              <TableHead className="w-12"><span className="sr-only">{tr("操作")}</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(() => {
              // The time is in the small line under the title, as a file's size is in the library; the
              // status is the one fact on the right. Every status starts on one line (STATUS_W), so their
              // icons read down as a column. Where a task came from is in the task itself.
              const row = (t: Task, nested = false) => {
              const Icon = SOURCE_ICON[t.source] ?? Monitor
                return (
                  <OpenableTableRow key={t.id} data-task={String(t.id)} className={cn(nested && NESTED)} onOpen={() => { setShowAllAffected(false); setOpen(t) }} onIntent={live ? () => warm(taskQuery(String(t.id))) : undefined}>
                    <TableCell className="max-w-0"><NameCell media={<><LogoTile className="max-sm:hidden"><Icon /></LogoTile><TaskStatusIcon status={t.status} className="hidden size-4 max-sm:block" /></>} title={t.title} sub={<span className="text-muted-foreground! tabular-nums" title={`${t.day} ${t.time}`}>{brief(`${t.day} ${t.time}`)}<span className={cn("sm:hidden", t.status === "review" && "text-warning")}> · {STATUS_LABEL[t.status]}</span></span>} /></TableCell>
                    <TableCell className="hidden pl-0 sm:table-cell"><TaskBadge status={t.status} /></TableCell>
                    <TableCell>
                      <RowMenu items={[
                        { label: tr("查看详情"), icon: Eye, onSelect: () => { setShowAllAffected(false); setOpen(t) } },
                        ...(t.automation ? [{ label: tr("查看自动化"), icon: Zap, href: `/automations/${t.automation}` }] : []),
                        ...(t.status === "failed" && mayCreate && !live ? [{ label: tr("复制为新任务"), icon: Copy, onSelect: () => createTask(t) }] : []),
                      ]} />
                    </TableCell>
                  </OpenableTableRow>
                )
              }
              return runsOf(paged.rows).map((g) => {
                if (g.length < 2) return row(g[0])
                const [head] = g
                const key = `${head.automation}:${g[g.length - 1].id}`
                const open = unfolded.has(key)
                const toggle = () => setUnfolded((was) => { const now = new Set(was); if (!now.delete(key)) now.add(key); return now })
                return (
                  <Fragment key={key}>
                    <OpenableTableRow onOpen={toggle}>
                      <TableCell className="max-w-0"><NameCell media={<><LogoTile className="max-sm:hidden"><Zap /></LogoTile><TaskStatusIcon status="done" className="hidden size-4 max-sm:block" /></>} title={head.title} sub={<span className="text-muted-foreground!">{tr("连续 {0} 次运行", [g.length])}<span className="tabular-nums" title={`${head.day} ${head.time}`}> · {brief(`${head.day} ${head.time}`)}</span></span>} /></TableCell>
                      {/* How many runs it folds is in the line under its title. */}
                      <TableCell className="hidden pl-0 sm:table-cell"><TaskBadge status="done" /></TableCell>
                      <TableCell><div className="flex justify-end"><Button variant="ghost" size="icon-sm" className="text-muted-foreground aria-expanded:bg-transparent aria-expanded:text-muted-foreground" aria-label={open ? tr("收起") : tr("展开")} aria-expanded={open} onClick={toggle}><ChevronDown aria-hidden="true" className={cn("size-4 transition-transform", !open && "-rotate-90")} /></Button></div></TableCell>
                    </OpenableTableRow>
                    {open && g.slice(0, SHOWN_RUNS).map((t) => row(t, true))}
                    {open && g.length > SHOWN_RUNS && (
                      <TableRow className={cn(NESTED, "h-10! hover:bg-transparent")}>
                        {/* Two columns on a phone, three above: the cell spans two and the third is the status's, which a phone hides. */}
                        <TableCell colSpan={2} className="py-0 sm:pl-18! max-sm:pl-13!">
                          <a href={`/automations/${head.automation}`} className={cn("inline-flex items-center gap-0.5 rounded-sm focus-visible:outline-1 focus-visible:outline-info-border", TEXT_LINK)}>{tr("查看全部 {0} 次运行", [g.length])}<ArrowRight className="size-3.5" /></a>
                        </TableCell>
                        <TableCell aria-hidden="true" className="hidden py-0 sm:table-cell" />
                      </TableRow>
                    )}
                  </Fragment>
                )
              })
            })()}
            <FillerRows paged={paged} cols={3} />
          </TableBody>
        </ListTable>
        )}

        {live ? <ServerPager index={feed.index} pages={feed.pages} unread={feed.unread} go={feed.go} total={feed.pending ? undefined : feed.data?.total ?? undefined} previous={feed.previous} next={feed.next} /> : <TablePager paged={paged} />}
      </div>

      {/* A task opens as every tall dialog does: a 56 px title bar (title, number, ✕), the body
          in a frame, its actions in a row under it. On a phone it fills the screen. */}
      <Dialog open={!!openKey} onOpenChange={(o) => { if (!o) closeTask() }}>
        <DialogContent showCloseButton={false}
          // The dialog itself takes the focus on open: on 上一条, its tooltip would cover the title.
          onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement).focus() }}
          onCloseAutoFocus={(e) => e.preventDefault()}
          // One size for every task, so 上一条 / 下一条 and ✕ stay under the pointer while stepping.
          className="flex h-[min(90vh,48rem)] w-[calc(100%-2rem)] max-w-4xl! flex-col gap-0 overflow-hidden p-0 max-sm:h-svh max-sm:w-full max-sm:max-w-full! max-sm:rounded-none">
          {!taskOpen && <>
            <div className="flex h-14 shrink-0 items-center gap-3 pr-3 pl-6">
              <DialogTitle className="text-base font-medium">{tr("任务")}</DialogTitle>
              <DialogDescription className="sr-only">{tr("任务")}</DialogDescription>
              <DialogClose asChild><Button variant="ghost" size="icon" className="ml-auto" aria-label={tr("关闭")}><X /></Button></DialogClose>
            </div>
            {detail.error
              ? <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-1 pb-5"><LoadError title={detail.error instanceof ApiError && detail.error.status === 404 ? tr("未找到该任务") : tr("任务详情加载失败")} error={detail.error} retry={() => void detail.refetch()} /></div>
              : <TaskSkeleton wholeBody />}
          </>}
          {taskOpen && <>
            <div className="flex h-14 shrink-0 items-center gap-3 pr-3 pl-6">
              <DialogTitle className="min-w-0 truncate text-base font-medium">{taskOpen.title}</DialogTitle>
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums max-sm:hidden">#{String(taskOpen.id).slice(0, 8)}</span>
              <DialogDescription className="sr-only">{taskOpen.goal}</DialogDescription>
              <div className="ml-auto flex shrink-0 items-center gap-1">
                {at >= 0 && <HeadStep previous={stepTo(-1)} next={stepTo(1)} />}
                <DialogClose asChild><Button variant="ghost" size="icon" aria-label={tr("关闭")}><X /></Button></DialogClose>
              </div>
            </div>
            {/* The body reads as a second-level page: the task's parts as tabs on a line (概况 is
                what came of it, with what waits for you first), under it the chosen part and, in
                a column at the right, the task's facts, straight on the dialog. What scrolls
                runs between that line and the one over the buttons; the facts stay in view. On
                a phone the facts go under the part. */}
            {taskOpen.goal || taskOpen.steps.length > 0 ? (
              <DetailTabs className="mx-6 shrink-0 max-sm:mx-4" value={tab} onValueChange={(v) => setPart({ of: openKey!, tab: v })} label={tr("任务")}
                tabs={[{ id: "overview" as const, label: tr("概况") }, ...(taskOpen.goal ? [{ id: "goal" as const, label: tr("目标") }] : []), ...(taskOpen.steps.length ? [{ id: "steps" as const, label: tr("步骤") }] : [])]} />
            ) : <div className="mx-6 shrink-0 border-b max-sm:mx-4" />}
            <ScrollBox className="min-h-0 flex-1">
              <div className="grid items-start gap-x-10 gap-y-6 px-6 py-5 max-sm:px-4 md:grid-cols-[minmax(0,1fr)_13rem]">
                <div className="flex min-w-0 flex-col gap-6">
                  {tab === "overview" && <>
                  {taskOpen.approval && (
                    <Part tone={taskOpen.destructive ? "destructive" : "warning"} title={<><Hand className={BESIDE_TEXT} aria-hidden="true" />{taskOpen.destructive ? <>{tr("等待你批准")} · {tr("删除后不可撤销")}</> : tr("等待你批准")}</>}>
                      <div className="flex flex-col gap-1.5 text-sm">
                        {taskOpen.approvalNote && <p className="whitespace-pre-wrap">{taskOpen.approvalNote}</p>}
                        <p className={cn("whitespace-pre-wrap", live ? "font-mono text-xs leading-relaxed text-muted-foreground" : !!taskOpen.approvalNote && "text-muted-foreground")}>{taskOpen.approval}</p>
                      </div>
                      {taskOpen.affected && (
                        <div className="flex flex-col items-start gap-2">
                          <Panel role="list" className="w-full tabular-nums">
                            {(showAllAffected ? taskOpen.affected : taskOpen.affected.slice(0, 5)).map((item) => <PanelRow key={item} role="listitem" className="min-h-10">{item}</PanelRow>)}
                          </Panel>
                          {!showAllAffected && taskOpen.affected.length > 5 && (
                            <Button variant="secondary" size="sm" onClick={() => setShowAllAffected(true)}>
                              {tr("展开其余 {0} 个", [taskOpen.affected.length - 5])}
                            </Button>
                          )}
                        </div>
                      )}
                    </Part>
                  )}
                  {live && openKey && detail.error && !detail.data && (
                    <Alert variant="destructive"><CircleAlert /><AlertTitle>{detail.error instanceof ApiError && detail.error.status === 404 ? tr("未找到该任务") : tr("任务详情加载失败")}</AlertTitle></Alert>
                  )}
                  {/* The list row is all there is until the task's own answer arrives. */}
                  {live && detail.isPending && <TaskSkeleton />}
                  {live && detail.data && (taskOpen.status === "running" || taskOpen.status === "queued") && (
                    <div role="status">
                      <Part title={<>
                        {taskOpen.status === "running" ? <Spinner aria-hidden="true" className={cn(BESIDE_TEXT, "text-info-border")} /> : <Clock className={cn(BESIDE_TEXT, "text-muted-foreground")} aria-hidden="true" />}
                        {taskOpen.status === "running" ? tr("Stevin 正在处理") : tr("排队中，将自动开始执行")}
                      </>}>
                        <p className="text-sm text-muted-foreground">{tr("完成后结果将显示在此处，你可以安全关闭此窗口。")}</p>
                      </Part>
                    </div>
                  )}
                  {taskOpen.result && (taskOpen.approval || taskOpen.error ? <Part title={tr("结果")}><Markdown text={taskOpen.result} breaks /></Part> : <Markdown text={taskOpen.result} breaks />)}
                  {taskOpen.error && (
                    <Part tone="destructive" title={<><CircleX className={BESIDE_TEXT} aria-hidden="true" />{tr("未完成")}</>}>
                      {taskOpen.errorNote && <p className="text-sm">{taskOpen.errorNote}</p>}
                      <ErrorLogBlock error={taskOpen.error} hasNote={!!taskOpen.errorNote} />
                    </Part>
                  )}
                  {taskOpen.status === "review" && live && detail.data && !canDecide(taskOpen) && (
                    <p className="text-sm text-muted-foreground">{tr("等待有审批权限的人处理。")}</p>
                  )}
                  </>}
                  {tab === "goal" && taskOpen.goal && <Markdown text={taskOpen.goal} breaks />}
                  {tab === "steps" && (
                    <Panel asChild>
                      <ol>
                        {taskOpen.steps.map((st, i) => (
                          <PanelRow asChild key={i}>
                            <li><span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-background text-xs tabular-nums">{i + 1}</span>{st}</li>
                          </PanelRow>
                        ))}
                      </ol>
                    </Panel>
                  )}
                </div>
                <div className="flex min-w-0 flex-col gap-5 text-sm max-md:grid max-md:grid-cols-2 max-md:gap-x-10 max-md:border-t max-md:pt-5 md:sticky md:top-5">
                  <Prop label={tr("状态")}><TaskBadge status={taskOpen.status} /></Prop>
                  {taskOpen.automation ? (
                    <Prop label={tr("来源")}>
                      {/* The list has no source column: the automation that fired the task is opened from here. */}
                      <a href={`/automations/${taskOpen.automation}`} className={cn(ICON_LINK, "rounded-sm focus-visible:outline-1 focus-visible:outline-info-border")}>
                        <span className="truncate">{live ? taskOpen.source : <>{tr("自动化")} · {automations.find((a) => a.id === taskOpen.automation)?.name ?? taskOpen.source}</>}</span><ArrowRight />
                      </a>
                    </Prop>
                  ) : <>
                    {taskOpen.requester && <Prop label={tr("发起人")}><span>{taskOpen.requester}</span></Prop>}
                    <Prop label={tr("来源")}><span>{taskOpen.source}</span></Prop>
                  </>}
                  <Prop label={tr("时间")}><Written text={`${taskOpen.day} ${taskOpen.time}`} /></Prop>
                  <Prop label={tr("用时")}><span className="tabular-nums">{taskOpen.duration}</span></Prop>
                  <Prop label={tr("模型")}><span>{taskOpen.model}</span></Prop>
                </div>
              </div>
            </ScrollBox>
            {/* On a phone the actions share the width, and wrap to a second row rather than run off the side. */}
            <div className="mx-6 flex shrink-0 items-center justify-end gap-2 border-t py-4 max-sm:mx-4 max-sm:flex-wrap max-sm:[&>button]:flex-1">
              {/* A run of an automation also opens that automation's own page. */}
              {taskOpen.automation && (
                <Button variant="ghost" className="mr-auto -ml-2.5 max-sm:w-full max-sm:justify-start" asChild>
                  <a href={`/automations/${taskOpen.automation}`} ><Zap data-icon="inline-start" />{tr("查看自动化")}<ArrowRight data-icon="inline-end" /></a>
                </Button>
              )}
              {taskOpen.status === "review" ? (
                <>
                  {(!live || taskOpen.canReject) && <Button variant="secondary" disabled={decision.isPending} onClick={() => decide(taskOpen, false)}>{tr("拒绝")}</Button>}
                  {live && taskOpen.canApprove && taskOpen.rememberLabel && <Button variant="secondary" disabled={decision.isPending} onClick={() => decide(taskOpen, true, true)}>{tr("批准并始终允许 {0}", [taskOpen.rememberLabel])}</Button>}
                  {(!live || taskOpen.canApprove) && <Button variant={taskOpen.destructive ? "destructive" : "default"} disabled={decision.isPending} onClick={() => decide(taskOpen, true)}>{taskOpen.approveLabel ?? tr("批准")}</Button>}
                </>
              ) : (
                <>
                  {taskOpen.result && <Button variant="secondary" onClick={async () => { try { await navigator.clipboard.writeText(taskOpen.result!); toast.success(tr("已复制结果")) } catch { toast.error(tr("复制失败，请重试")) } }}><Copy data-icon="inline-start" />{tr("复制结果")}</Button>}
                  {mayCreate && <Button variant="secondary" onClick={() => { closeTask(); createTask(taskOpen) }}>{tr("复制为新任务")}</Button>}
                </>
              )}
            </div>
          </>}
        </DialogContent>
      </Dialog>

      {/* 新建任务 in the same dialog, narrower and without the column. */}
      <Dialog open={showCreate} onOpenChange={(o) => o ? setCreating(true) : closeCreate()}>
        <DialogContent showCloseButton={false}
          className="flex max-h-[calc(100svh-2rem)] w-[calc(100%-2rem)] max-w-2xl! flex-col gap-0 overflow-hidden p-0 max-sm:h-svh max-sm:max-h-svh max-sm:w-full max-sm:max-w-full! max-sm:rounded-none">
          <div className="flex h-14 shrink-0 items-center gap-3 pr-3 pl-6">
            <DialogTitle className="text-base font-medium">{tr("新建任务")}</DialogTitle>
            <DialogDescription className="sr-only">{tr("Stevin 将在后台执行；涉及敏感操作时会先暂停并请求你的审批。")}</DialogDescription>
            <DialogClose asChild><Button variant="ghost" size="icon" className="ml-auto" aria-label={tr("关闭")}><X /></Button></DialogClose>
          </div>
          <ScrollBox className="min-h-0 flex-1">
          <form
            id="create"
            className="flex flex-col px-6 pt-1 pb-5 max-sm:px-4"
            noValidate
            onSubmit={(e) => {
              e.preventDefault()
              const title = taskDraft.title.trim()
              const goal = taskDraft.goal.trim()
              if (!goal) { setGoalMissing(true); return }
              const taskTitle = title || goal.split(/\r?\n/)[0].slice(0, 40)
              if (live) { creation.mutate({ title: taskTitle, goal }); return }
              const selectedMember = people.find((member) => member.email === runAs) ?? currentUser
              // Into the demo's data too: the shell opens /activity/<id> only for a task it knows.
              const task: Task = { id: Math.max(0, ...items.map((t) => Number(t.id)), ...seed.map((t) => Number(t.id))) + 1, title: taskTitle, goal, status: "running", requester: selectedMember.name, source: tr("控制台"), day: tr("今天"), time: dayTime(new Date().toISOString())?.time ?? "", duration: "—", model: model === "default" ? "gpt-5.1" : model, steps: [tr("已开始")] }
              seed.unshift(task)
              setItems((all) => all.includes(task) ? [...all] : [task, ...all])
              commit(() => setCreating(false))
              toast.success(tr("任务已启动"), { description: taskTitle })
            }}
          >
            <FieldGroup className="gap-4">
              <Field>
                <FieldLabel htmlFor="f-goal">{tr("想让 Stevin 做什么？")}</FieldLabel>
                <Textarea id="f-goal" name="goal" value={taskDraft.goal} autoFocus className="min-h-32 rounded-xl border-transparent bg-secondary text-foreground focus-visible:border-info-border focus-visible:bg-background focus-visible:ring-0" placeholder={tr("具体说明目标、范围和结果输出位置。Stevin 将在后台执行，涉及敏感操作时会先暂停并请求你的审批。")} aria-invalid={goalMissing || undefined} onChange={(e) => {
                  setGoalMissing(false)
                  setTaskDraft({ ...taskDraft, goal: e.target.value })
                }} />
                {goalMissing && <FieldError>{tr("请先描述要做什么。")}</FieldError>}
              </Field>
              {/* Core runs a console task on the org's task model as the signed-in person, with no
                  references yet: those choices are the demo's until it can take them. */}
              {!live && <><div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="f-model">{tr("模型")}</FieldLabel>
                  <MenuSelect id="f-model" value={model} onValueChange={setModel} label={tr("模型")} options={TASK_MODEL_OPTIONS} />
                </Field>
                <Field>
                  <FieldLabel htmlFor="f-run-as">{tr("运行身份")}</FieldLabel>
                  <MenuSelect id="f-run-as" value={runAs} onValueChange={setRunAs} label={tr("运行身份")} options={RUN_AS_OPTIONS} />
                </Field>
              </div>
              <div className="flex flex-col gap-2">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" variant="secondary" className="w-fit"><BookOpen data-icon="inline-start" />{tr("引用资料")}</Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="max-h-72 w-72 overflow-y-auto">
                    {library.slice(0, 8).map((item) => (
                      <DropdownMenuCheckboxItem key={item.id} checked={references.includes(String(item.id))} onCheckedChange={(checked) => setReferences((all) => checked ? [...all, String(item.id)] : all.filter((id) => id !== String(item.id)))}>
                        {item.name}
                      </DropdownMenuCheckboxItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
                {references.length > 0 && <div className="flex flex-wrap gap-1.5">
                  {references.map((id) => {
                    const item = library.find((entry) => String(entry.id) === id)
                    return item && <Badge key={id} variant="outline" className="max-w-full gap-1.5 bg-background font-normal">
                      <span className="truncate">{item.name}</span>
                      <button type="button" aria-label={tr("移除 {0}", [item.name])} onClick={() => setReferences((all) => all.filter((entry) => entry !== id))} className="flex size-4 shrink-0 items-center justify-center rounded hover:bg-muted"><X className="size-3" /></button>
                    </Badge>
                  })}
                </div>}
              </div></>}
              <Collapsible open={moreOpen} onOpenChange={setMoreOpen}>
                <CollapsibleTrigger asChild>
                  <Button type="button" variant="ghost" size="sm" className="w-fit justify-start gap-2">
                    <ChevronRight className={cn("size-4 text-muted-foreground transition-transform", moreOpen && "rotate-90")} />
                    {tr("更多选项")}
                  </Button>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <Field className="pt-2">
                    <FieldLabel htmlFor="f-title">{tr("标题")}</FieldLabel>
                    <Input id="f-title" name="title" value={taskDraft.title} onChange={(e) => setTaskDraft({ ...taskDraft, title: e.target.value })} placeholder={tr("留空时由 Stevin 自动命名")} maxLength={120} />
                  </Field>
                </CollapsibleContent>
              </Collapsible>
            </FieldGroup>
          </form>
          </ScrollBox>
          <div className="flex shrink-0 items-center justify-end gap-2 px-6 pt-1 pb-5 max-sm:px-4">
            <Button variant="secondary" onClick={closeCreate}>{tr("取消")}</Button>
            <Button type="submit" form="create" disabled={creation.isPending}>{tr("开始运行")}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
