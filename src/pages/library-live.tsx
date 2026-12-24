// The library on core's data (console/routers/library.py): every transcript and saved file the
// signed-in person may read, under the same scope the agent reads them with. What is in one never
// changes: a transcript reads (summary, its sections or its text), a file downloads
// (GET /api/artifacts/{id}/download), each version its own row. Its name can change and it can be
// deleted, by those core says may (can_edit, can_delete).
import { parseUrlList, serializeUrlList, useUrlState } from "@/lib/url-state"
import * as React from "react"
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowRight, Check, ChevronRight, Copy, Download, Eye, FileAudio, FileText, History, Link2, Pencil, Search, Trash2, WrapText } from "lucide-react"
import { toast } from "@/lib/toast"

import { useDraftGuard } from "@/components/draft-guard"
import { copyLibraryLink, DeleteLibraryDialog, editableName, nameError, RenameLibraryDialog, useRenameLibraryItem } from "@/components/library-actions"
import { DetailGrid, DetailHead, DetailTabs, EditActions, Facts, FactTag, HeadMore, openDetail, Panel, PanelRow, Prop, Section, useListed } from "@/components/detail"
import { useListQuery } from "@/components/list-toolbar"
import { ItemList, ItemRow, RowMenu, TablePager, usePageWithin, useServerPaged } from "@/components/page-table"
import { NoMatch, PageEmpty } from "@/components/list-states"
import { SessionFindBar } from "@/components/session-elements"
import { Button } from "@/components/ui/button"
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { FilterMenu, LibraryNew, LibrarySearch, LibraryTools, LibraryToolsSlot } from "@/components/library-tools"
import { TopBar } from "@/components/top-bar"
import { ActivityPage } from "@/pages/activity"
import { tasks as demoTasks } from "@/demo"
import type { TaskPage } from "@/lib/tasks"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { tr } from "@/i18n"
import { api, ApiError } from "@/lib/api"
import { isLiveAuth } from "@/lib/auth-api"
import { sameName, type Artifact, type Listed } from "@/lib/library"
import { LIBRARY_PAGE_SIZE, libraryListQuery, libraryPageQuery, liveCallsQuery } from "@/lib/page-queries"
import { navigate } from "@/lib/router"
import { CallHistoryList } from "@/components/live-history"
import { SessionsList } from "@/pages/sessions"
import { useSession, warm } from "@/session"
import { demoListSessions, fetchSessions, getSessionTitle, useSessionTitle } from "@/lib/sessions"
import { dayTime, stamp, whenExact } from "@/lib/time"
import { When } from "@/components/when"
import { cn, ICON_LINK } from "@/lib/utils"
import { ListSkeleton, LoadError } from "@/components/list-states"
import { DetailSkeleton } from "@/components/detail"

// A demo task says only "today 14:32": dated here so it sorts among the rest.
const demoStamp = (day: string, time: string) => {
  const back = day === tr("今天") ? 0 : day === tr("昨天") ? 1 : null
  const [h, m] = time.split(":").map(Number)
  if (back === null || Number.isNaN(h)) return null
  const d = new Date(); d.setDate(d.getDate() - back); d.setHours(h, m || 0, 0, 0)
  return d.toISOString()
}
const isFile = (a: { kind: string }) => a.kind === "file"
const clock = (s: number) => { const t = Math.round(s); const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60; return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}` }
const minutes = (s: number) => s >= 60 ? tr("{0} 分钟", [Math.round(s / 60)]) : tr("{0} 秒", [Math.round(s)])
const bytes = (n: number) => n >= 1 << 20 ? `${(n / (1 << 20)).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} B`
const nameOf = (a: { kind: string; title: string; filename?: string; created: string | null }) => isFile(a) ? a.filename || tr("文件") : a.title || tr("通话 {0}", [whenExact(a.created)])
const typeOf = (a: { kind: string; filename?: string }) => isFile(a) ? a.filename?.includes(".") ? a.filename.split(".").pop()!.toUpperCase() : tr("文件") : tr("逐字稿")
// A transcript without sections still arrives one turn a line: "[00:10–00:12] speaker_0: text".
const TURN = /^\[(\d[\d:]*)\s*[–-]\s*[\d:]+\]\s*(?:([^:：]{1,40})[:：]\s*)?(.*)$/
const turnsOf = (body: string) => {
  const lines = body.split("\n").filter((l) => l.trim())
  const turns = lines.map((l) => TURN.exec(l))
  return lines.length && turns.every(Boolean) ? turns.map((m) => ({ at: m![1], who: m![2]?.trim() ?? "", text: m![3] })) : null
}
// Core names a language by its ISO 639 code and an unnamed voice "speaker_0": said in words here.
const LANGUAGES: Record<string, string> = { zho: "中文", cmn: "中文", zh: "中文", yue: "粤语", eng: "英语", en: "英语", jpn: "日语", ja: "日语", kor: "韩语", ko: "韩语", fra: "法语", fr: "法语", deu: "德语", de: "德语", spa: "西班牙语", es: "西班牙语" }
const languageName = (code: string) => { const k = code.toLowerCase().split(/[-_]/)[0]; return LANGUAGES[k] ? tr(LANGUAGES[k]) : code }
const speakerName = (who: string) => { const m = /^speaker[_ ]?(\d+)$/i.exec(who); return m ? tr("说话人 {0}", [Number(m[1]) + 1]) : who }

// Core streams the file from its own address; the demo has none, so its file is in the
// record: a note in place of an image or a workbook, named .txt so it opens.
async function download(id: string) {
  if (isLiveAuth) { window.location.assign(`/api/artifacts/${encodeURIComponent(id)}/download`); return }
  const a = await api<Artifact>(`/api/artifacts/${encodeURIComponent(id)}`)
  Object.assign(document.createElement("a"), { href: a.download, download: a.body ? a.filename : `${a.filename}.txt` }).click()
}

export function LiveLibraryPage({ sub }: { sub?: string }) {
  if (sub) return <LiveArtifact key={sub} id={sub} />
  return <LibraryTabs />
}

// Activity keeps its own address (/activity, /activity/<task>) and shows as the Library's tab.
export function LibraryActivityPage({ sub }: { sub?: string }) {
  const { visible } = useSession()
  if (!visible("library")) return <ActivityPage sub={sub} />
  return <LibraryTabs forced="activity" sub={sub} />
}

function LibraryTabs({ forced, sub }: { forced?: "activity"; sub?: string }) {
  const { visible } = useSession()
  const [tab, setTab] = useUrlState("tab", "")
  const [q, setQ] = useUrlState("q", "")
  const [slot, setSlot] = React.useState<HTMLDivElement | null>(null)
  const legacyFilters = ["q", "sort", "kind", "owner", "page"].some((key) => new URLSearchParams(location.search).has(key))
  const tabs = [
    { id: "recents", label: tr("最近|资料库") },
    { id: "artifacts", label: tr("资料|资料库") },
    ...(visible("activity") ? [{ id: "activity", label: tr("活动") }] : []),
    ...(visible("sessions") ? [{ id: "chat", label: tr("聊天") }] : []),
    ...(visible("live") ? [{ id: "voice", label: tr("语音") }] : []),
  ]
  const active = forced ?? tabs.find((t) => t.id === tab)?.id ?? (legacyFilters ? "artifacts" : "recents")
  // The search carries over; filters and page numbers belong to one tab only.
  const select = (id: string) => {
    if (id === active) return
    const query = q ? "q=" + encodeURIComponent(q) : ""
    if (id === "activity") navigate("activity", { replace: true, search: query && "?" + query })
    else navigate("library", { replace: true, search: "?tab=" + id + (query && "&" + query) })
  }
  return <>
    <TopBar slot="actions"><LibrarySearch value={q} onChange={(value) => {
      if (!tab && !forced && (active === "artifacts" || value)) setTab(active)
      setQ(value)
    }} /></TopBar>
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <DetailTabs value={active} tabs={tabs} label={tr("资料库")} variant="plain" className="mb-0" onValueChange={select} />
      <div ref={setSlot} className="ml-auto flex items-center gap-1 empty:hidden" />
    </div>
    <LibraryToolsSlot.Provider value={slot}>
      {active === "recents" ? <LibraryRecents /> : active === "activity" ? <ActivityPage library sub={sub} />
        : active === "chat" ? <SessionsList library /> : active === "voice" ? <LibraryCalls /> : <LiveLibraryList />}
    </LibraryToolsSlot.Provider>
  </>
}


function RecentChatTitle({ id, title }: { id: string; title: string }) {
  return <>{useSessionTitle(id, title)}</>
}

function LibraryRecents() {
  const { visible, live, me } = useSession()
  const artifacts = useQuery(libraryListQuery)
  const chats = useQuery({
    queryKey: ["library", "recent-chats", me.user.id],
    queryFn: () => live ? fetchSessions(null, LIBRARY_PAGE_SIZE) : demoListSessions(null, LIBRARY_PAGE_SIZE),
    enabled: visible("sessions"),
  })
  const calls = useQuery({ ...liveCallsQuery, enabled: visible("live") })
  const tasks = useQuery({
    queryKey: ["library", "recent-tasks"],
    queryFn: async () => live
      ? (await api<TaskPage>("/api/tasks/page?filter=all&sort=newest&counts=false&limit=" + LIBRARY_PAGE_SIZE)).tasks
      : demoTasks.map((t) => ({ id: String(t.id), title: t.title, created: demoStamp(t.day, t.time) })),
    enabled: visible("activity"),
  })
  const [q] = useUrlState("q", "")
  const queryClient = useQueryClient()
  // Search the title the row shows: a background task's chat takes the task's full name.
  const chatTitle = (id: string, title: string) => {
    const taskId = /^\[Background task execution\]/i.test(title.trim()) ? id.match(/:task:([\w-]+)$/)?.[1] : undefined
    const full = taskId && (tasks.data?.find((t) => t.id === taskId)?.title
      || queryClient.getQueryData<{ title?: string }>(["tasks", "detail", taskId])?.title)
    return getSessionTitle(id, full?.trim() || title)
  }
  const sources = [artifacts, ...(visible("activity") ? [tasks] : []), ...(visible("sessions") ? [chats] : []), ...(visible("live") ? [calls] : [])]
  const failed = sources.filter((source) => source.isError)
  const entries: { route: string; title: string; search?: string; date: string | null; type: string; session?: string }[] = [
    ...(artifacts.data?.artifacts ?? []).map((a) => ({
      route: "library/" + a.id, title: nameOf(a), date: a.created, type: typeOf(a),
    })),
    ...(visible("activity") ? tasks.data ?? [] : []).map((t) => ({
      route: "activity/" + encodeURIComponent(t.id), title: t.title || tr("任务"), date: t.created, type: tr("任务|对话"),
    })),
    ...(visible("sessions") ? chats.data?.sessions ?? [] : []).map((s) => ({
      route: "sessions/" + encodeURIComponent(s.session_id), title: s.title || tr("无标题对话"),
      search: chatTitle(s.session_id, s.title || tr("无标题对话")),
      date: s.last_at, type: tr("聊天"), session: s.session_id,
    })),
    ...(visible("live") ? calls.data?.calls ?? [] : []).map((c) => ({
      route: "live/" + encodeURIComponent(c.call_sid), title: c.first_words || tr("语音通话"),
      date: c.started_at, type: tr("语音"),
    })),
  ]
  const recent = entries.map((e) => ({ ...e, timestamp: stamp(e.date)?.getTime() ?? 0 }))
    .sort((a, b) => b.timestamp - a.timestamp).slice(0, LIBRARY_PAGE_SIZE)
  const rows = recent.filter((e) => (e.search ?? e.title).toLowerCase().includes(q.trim().toLowerCase()))
  useListed("library", rows.filter((e) => e.route.startsWith("library/")).map((e) => "/" + e.route))
  useListed("sessions", rows.filter((e) => e.route.startsWith("sessions/")).map((e) => "/" + e.route))
  if (sources.some((source) => source.isPending)) return <ListSkeleton media="none" meta={null} menu={false} />
  const groups = new Map<string, typeof rows>()
  for (const row of rows) {
    const day = dayTime(row.date)?.day ?? "—"
    if (!groups.has(day)) groups.set(day, [])
    groups.get(day)!.push(row)
  }
  return <div className="flex flex-col gap-5">
    <LibraryTools><LibraryNew /></LibraryTools>
    {failed.length > 0 && <p className="text-sm text-muted-foreground">
      {tr("部分记录加载失败。")} <Button variant="link" size="sm" onClick={() => failed.forEach((source) => void source.refetch())}>{tr("重试")}</Button>
    </p>}
    {!recent.length && !failed.length && <PageEmpty description={tr("还没有最近记录。")} />}
    {!rows.length && q.trim() && <NoMatch>{tr("没有匹配的最近记录。")}</NoMatch>}
    {[...groups].map(([day, items]) => (
      <section key={day}>
        <h2 className="mb-1 mt-2 text-sm font-medium text-muted-foreground">{day}</h2>
        <ItemList>
          {items.map((item) => (
            <ItemRow key={item.route}
              title={item.session ? <RecentChatTitle id={item.session} title={item.title} /> : item.title}
              meta={[item.type, dayTime(item.date)?.time].filter(Boolean).join(" · ")}
              onOpen={() => navigate(item.route, { state: { fromLibrary: true } })} />
          ))}
        </ItemList>
      </section>
    ))}
  </div>
}

function LibraryCalls() {
  const calls = useQuery(liveCallsQuery)
  const [q] = useUrlState("q", "")
  return <>
    <LibraryTools><LibraryNew /></LibraryTools>
    <CallHistoryList embedded calls={calls.data?.calls ?? []} query={q}
      loading={calls.isLoading} error={calls.isError} onRetry={() => void calls.refetch()}
      onOpen={(call) => navigate(`live/${encodeURIComponent(call.call_sid)}`, { state: { fromLibrary: true } })} />
  </>
}

// Core's orders for the library; the address keeps the names the list has always used.
const LIBRARY_SORTS = [
  { value: "recent", label: tr("最近"), core: "newest" },
  { value: "name", label: tr("名称"), core: "name" },
]
const KINDS = ["transcript", "file"]
function LiveLibraryList() {
  const { me } = useSession()
  const [kindParam, setKindParam] = useUrlState("kind", "")
  const [ownerParam, setOwnerParam] = useUrlState("owner", "")
  // The item outlives `open`, so a closing dialog keeps its words.
  const [asked, setAsked] = React.useState<{ what: "rename" | "delete"; a: Listed; open: boolean } | null>(null)
  const closeAsked = () => setAsked((x) => x && { ...x, open: false })
  const types = parseUrlList(kindParam, KINDS, {
    "逐字稿": "transcript", Transcript: "transcript", "文件": "file", File: "file",
  })
  // An owner in the address is core's to check: it only ever answers with rows this person may read.
  const selectedOwners = [...new Set(ownerParam.split(",").map((id) => id.trim()).filter(Boolean))]
  const tools = useListQuery(LIBRARY_SORTS)
  const pager = useServerPaged(`${types.join(",")}|${selectedOwners.join(",")}|${tools.key}`, LIBRARY_PAGE_SIZE)
  const list = useQuery({
    ...libraryPageQuery({
      page: pager.page, limit: pager.size, q: tools.term,
      sort: LIBRARY_SORTS.find((o) => o.value === tools.sort)!.core,
      kind: types.join(","), owner: selectedOwners.join(","),
    }),
    placeholderData: keepPreviousData,
  })
  const rows = list.data?.artifacts ?? []
  const facets = list.data?.facets
  React.useEffect(() => { if (list.data) noteFiles(list.data.artifacts.filter(isFile).map((a) => a.id)) }, [list.data])
  usePageWithin(pager.page, list.isPlaceholderData ? undefined : list.data?.total, pager.size, pager.setPage)
  const paged = pager.of(list.data?.total, rows.length)
  // Keyed by person, labelled by name: two people may share a name.
  const owners = facets?.owners ?? []
  const setTypes = (values: string[]) => setKindParam(serializeUrlList(values, KINDS))
  const setOwners = (values: string[]) => setOwnerParam([...new Set(values)].join(","))
  const kindOptions = [
    { value: "transcript", label: tr("逐字稿"), ...(facets ? { count: facets.kinds.transcript } : {}) },
    { value: "file", label: tr("文件"), ...(facets ? { count: facets.kinds.file } : {}) },
  ]
  // A chosen owner stays in the menu (and its chip stays removable) when the search leaves
  // them nothing: core lists only owners with matches, under the name last seen for them.
  const [ownerNames, setOwnerNames] = React.useState<{ from?: unknown; names: Record<string, string> }>({ names: {} })
  if (facets?.owners && ownerNames.from !== facets.owners) {
    const named = Object.fromEntries(facets.owners.filter((o) => o.name).map((o) => [o.id, o.name]))
    setOwnerNames({ from: facets.owners, names: { ...ownerNames.names, ...named } })
  }
  const ownerOptions = [
    ...owners.map((o) => ({ value: o.id, label: o.name || o.id, count: o.count })),
    ...selectedOwners.filter((id) => !owners.some((o) => o.id === id))
      .map((id) => ({ value: id, label: ownerNames.names[id] ?? id, count: 0 })),
  ]
  const chosen = tools.searching || selectedOwners.length > 0 || types.length > 0
  // Nothing chosen and nothing found: the library itself is empty.
  const empty = !!list.data && !list.isPlaceholderData && !chosen && list.data.total === 0
  useListed("library", rows.map((a) => `/library/${a.id}`))
  if (list.error && !list.data) return (
    <LoadError title={tr("资料加载失败")} error={list.error} retry={() => void list.refetch()} />
  )
  return (
    <div className="flex flex-col gap-4">
      {!empty && <LibraryTools>
        {(owners.length > 1 || selectedOwners.length > 0) && <FilterMenu label={tr("归属人")} value={selectedOwners.length === 1 ? selectedOwners[0] : ""}
          onValueChange={(id) => setOwners(id ? [id] : [])}
          options={[
            { value: "", label: tr("所有人的资料"), short: tr("所有人") },
            ...(ownerOptions.some((o) => o.value === me.user.id) ? [{ value: me.user.id, label: tr("我的资料") }] : []),
            ...ownerOptions.filter((o) => o.value !== me.user.id).map((o) => ({ value: o.value, label: o.label })),
          ]} />}
        <FilterMenu label={tr("类型|资料")} value={types.length === 1 ? types[0] : ""} onValueChange={(v) => setTypes(v ? [v] : [])}
          options={[{ value: "", label: tr("全部"), short: tr("类型|资料") }, ...kindOptions.map((o) => ({ value: o.value, label: o.label }))]} />
        <LibraryNew />
      </LibraryTools>}
      {!list.data ? <ListSkeleton media="none" meta={null} /> : empty ? (
        <PageEmpty title={tr("还没有资料")} description={tr("让 Stevin 生成文档、报告或会议纪要。保存后，文件会显示在这里。")} />
      ) : rows.length === 0 && !tools.searching && selectedOwners.length === 0 && types.length === 1 ? (
        <PageEmpty title={types[0] === "file" ? tr("还没有文件") : tr("还没有逐字稿")}
          description={types[0] === "file" ? tr("让 Stevin 生成文档、报告或会议纪要。保存后，文件会显示在这里。") : tr("已保存的逐字稿会显示在这里。")} />
      ) : rows.length ? (
        <ItemList filler={paged.filler}>
          {rows.map((a) => (
            <ItemRow key={a.id} onOpen={() => openDetail("library", a.id)} onIntent={() => warm(artifactQuery(a.id))}
              title={nameOf(a)}
              // The one line under the name ends with when it was made; size and length are in the item itself.
              meta={<span className="tabular-nums">{[typeOf(a), a.person_name].filter(Boolean).join(" · ")}{" · "}<When value={a.created} label={tr("创建时间")} className="" /></span>}
              menu={<RowMenu items={[
                { label: tr("查看详情"), icon: Eye, onSelect: () => openDetail("library", a.id) },
                ...(isFile(a) ? [{ label: tr("下载"), icon: Download, onSelect: () => { void download(a.id) } }] : []),
                { label: tr("复制链接"), icon: Link2, onSelect: () => void copyLibraryLink(a.id) },
                ...(a.can_edit ? [{ label: tr("重命名"), icon: Pencil, onSelect: () => setAsked({ what: "rename", a, open: true }) }] : []),
                "separator",
                ...(a.can_delete ? [{ label: tr("删除"), icon: Trash2, destructive: true, onSelect: () => setAsked({ what: "delete", a, open: true }) }] : []),
              ]} />} />
          ))}
        </ItemList>
      ) : <NoMatch>{tools.searching ? tr("没有与「{0}」匹配的资料", [tools.q.trim()]) : tr("没有符合筛选条件的资料")}</NoMatch>}
      <TablePager paged={paged} />
      {asked?.what === "rename" && <RenameLibraryDialog a={asked.a} open={asked.open} onOpenChange={closeAsked} />}
      {asked?.what === "delete" && <DeleteLibraryDialog a={asked.a} name={nameOf(asked.a)} ids={[asked.a.id]} open={asked.open} onOpenChange={closeAsked} />}
    </div>
  )
}

// The files this browser has opened or listed, kept across reloads: one opened by its address
// (a reload, a pasted link) gets the skeleton without a tab line too. Newest last, 300 at most.
const FILES = "hl-library-files"
const seenFiles = (): string[] => {
  try { const ids: unknown = JSON.parse(localStorage.getItem(FILES) ?? "[]"); return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string") : [] } catch { return [] }
}
const noteFiles = (ids: string[]) => {
  if (!ids.length) return
  const seen = seenFiles()
  if (ids.every((id) => seen.includes(id))) return
  try { localStorage.setItem(FILES, JSON.stringify([...seen.filter((id) => !ids.includes(id)), ...ids].slice(-300))) } catch { /* private window */ }
}

const artifactQuery = (id: string) => ({
  queryKey: ["library", id],
  queryFn: () => api<Artifact>(`/api/artifacts/${encodeURIComponent(id)}`),
})

function LiveArtifact({ id }: { id: string }) {
  const one = useQuery(artifactQuery(id))
  // What the list already said this is, if the list was read (else what this browser remembers):
  // a file's page has no tabs, and its skeleton draws none.
  const listed = useQueryClient().getQueriesData<{ artifacts: Listed[] }>({ queryKey: ["library", "list"] })
    .flatMap(([, page]) => page?.artifacts ?? []).find((x) => x.id === id)
  const [active, setActive] = React.useState<string | null>(null)
  const [tab, setTab] = React.useState<"overview" | "text">("overview")
  const [copiedBody, setCopiedBody] = React.useState(false)
  const [wrapLines, setWrapLines] = React.useState(true)
  const [findOpen, setFindOpen] = React.useState(false)
  const [draft, setDraft] = React.useState<string | null>(null)
  const [deleting, setDeleting] = React.useState(false)
  const [findQuery, setFindQuery] = React.useState("")
  const [findIndex, setFindIndex] = React.useState(0)
  const refs = React.useRef<Record<string, HTMLDivElement | null>>({})
  React.useEffect(() => {
    if (tab !== "text" || !active) return
    refs.current[active]?.scrollIntoView({ behavior: "smooth", block: "center" })
    const timer = window.setTimeout(() => setActive(null), 1300)
    return () => window.clearTimeout(timer)
  }, [tab, active])
  const a = one.data
  const guard = useDraftGuard(!!a && draft !== null && !sameName(draft, editableName(a).stem))
  const rename = useRenameLibraryItem(() => guard.commit(() => setDraft(null)))
  const isFileNow = !!a && isFile(a)
  React.useEffect(() => { if (isFileNow) noteFiles([id]) }, [isFileNow, id])
  React.useEffect(() => {
    if (tab !== "text" || isFileNow) return
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "f") {
        e.preventDefault()
        setFindOpen(true)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [tab, isFileNow])

  const turns = React.useMemo(
    () => (!a || isFile(a) || a.sections.length ? null : turnsOf(a.body)),
    [a],
  )
  const normalizedFind = findQuery.trim().toLowerCase()
  const matchKeys = React.useMemo<string[]>(() => {
    if (!a || isFile(a) || !normalizedFind) return []
    if (a.sections.length) {
      return a.sections.filter((s) => s.text.toLowerCase().includes(normalizedFind)).map((s) => s.id)
    }
    if (turns) {
      return turns
        .map((t, i) => ({ key: `turn-${i}`, hay: `${speakerName(t.who)} ${t.text}`.toLowerCase() }))
        .filter((x) => x.hay.includes(normalizedFind))
        .map((x) => x.key)
    }
    return a.body.toLowerCase().includes(normalizedFind) ? ["body"] : []
  }, [a, turns, normalizedFind])
  const safeFindIndex = matchKeys.length > 0 ? ((findIndex % matchKeys.length) + matchKeys.length) % matchKeys.length : 0
  const activeMatchKey = matchKeys[safeFindIndex] ?? null

  const stepFind = (delta: 1 | -1) => {
    if (matchKeys.length === 0) return
    const next = (safeFindIndex + delta + matchKeys.length) % matchKeys.length
    setFindIndex(next)
    const key = matchKeys[next]
    if (key) refs.current[key]?.scrollIntoView({ behavior: "smooth", block: "center" })
  }

  // Deleted since it was last read: what this tab still holds of it is not shown.
  const gone = one.error instanceof ApiError && one.error.status === 404
  if (one.error && (!a || gone)) return (
    <LoadError title={gone ? tr("未找到该资料") : tr("资料加载失败")} error={one.error} />
  )
  if (!a) return <DetailSkeleton tabs={!(listed ? isFile(listed) : seenFiles().includes(id))} />
  const file = isFile(a)
  const name = nameOf(a)
  const saveName = () => {
    if (draft === null || rename.isPending) return
    if (sameName(draft, editableName(a).stem)) setDraft(null)
    else rename.mutate({ id, name: draft.trim() })
  }
  const copyTextBody = async () => {
    const raw = file
      ? a.body
      : a.sections.length
        ? a.sections.map((s) => `[${clock(s.start_s)}] ${s.text}`).join("\n")
        : a.body
    try {
      await navigator.clipboard.writeText(raw)
      setCopiedBody(true)
      toast.success(tr("已复制"))
      window.setTimeout(() => setCopiedBody(false), 1800)
    } catch {
      toast.error(tr("复制失败，请重试"))
    }
  }
  // A chapter is in 逐字稿: go there first, then to its lines.
  const jump = (sid: string) => { setTab("text"); setActive(sid) }
  const text = file ? Boolean(a.body) : true
  const shown = text ? tab : "overview"
  const size = file ? bytes(a.size_bytes ?? 0) : tr("{0} 字", [a.chars])
  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media={file ? <FileText className="size-5" /> : <FileAudio className="size-5" />}
        title={name}
        editTitle={draft === null ? undefined : { value: draft, onChange: setDraft, label: tr("名称"), invalid: !!nameError(draft) }}
        meta={<><span>{typeOf(a)}</span><span>{file ? bytes(a.size_bytes ?? 0) : a.duration_s ? minutes(a.duration_s) : tr("{0} 字", [a.chars])}</span></>}
        actions={draft !== null ? <EditActions onCancel={() => guard.discard(() => setDraft(null))} onSave={saveName} disabled={rename.isPending} reason={sameName(draft, editableName(a).stem) ? undefined : nameError(draft)} /> : <>
          {a.download && (!file || a.body) && <Button variant="outline" asChild><a href={a.download} download><Download data-icon="inline-start" />{tr("下载")}</a></Button>}
          <HeadMore>
            {a.can_edit && <DropdownMenuItem onSelect={() => setDraft(editableName(a).stem)}><Pencil />{tr("重命名")}</DropdownMenuItem>}
            <DropdownMenuItem onSelect={() => void copyLibraryLink(id)}><Link2 />{tr("复制链接")}</DropdownMenuItem>
            {a.can_delete && <DropdownMenuSeparator />}
            {a.can_delete && <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(true)}><Trash2 />{tr("删除")}</DropdownMenuItem>}
          </HeadMore>
        </>}
      />
      <DeleteLibraryDialog a={a} name={name} ids={[id, ...(a.versions ?? []).map((v) => v.id)]} open={deleting} onOpenChange={setDeleting} onDone={() => navigate("library", { replace: true })} />
      {/* 概况 is what it is; 逐字稿 / 内容 is the text itself, on the page as it reads. */}
      {text && (
        <DetailTabs
          className="-mt-3 -mb-2"
          value={tab}
          onValueChange={setTab}
          label={tr("资料")}
          tabs={[{ id: "overview", label: tr("概况") }, { id: "text", label: file ? tr("内容") : tr("逐字稿") }]}
          end={
            !file && shown === "text" ? (
              <>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant={findOpen ? "secondary" : "ghost"}
                      size="icon-sm"
                      aria-label={tr("在当前对话中查找")}
                      onClick={() => setFindOpen((v) => !v)}
                      className="size-7 rounded-lg text-muted-foreground hover:text-foreground"
                    >
                      <Search className="size-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{tr("在当前对话中查找")}</TooltipContent>
                </Tooltip>
                {(a.sections.length > 0 || a.body) && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={copiedBody ? tr("已复制") : tr("复制全文")}
                        onClick={() => void copyTextBody()}
                        className="size-7 rounded-lg text-muted-foreground hover:text-foreground"
                      >
                        {copiedBody ? <Check className="size-4" /> : <Copy className="size-4" />}
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>{copiedBody ? tr("已复制") : tr("复制全文")}</TooltipContent>
                  </Tooltip>
                )}
              </>
            ) : undefined
          }
        />
      )}
      {shown === "text" ? (
        file
          ? (
            <div className="overflow-hidden rounded-xl border border-border/80 bg-background">
              <div className="flex items-center justify-between gap-2 border-b border-border/70 bg-muted/30 px-3.5 py-2">
                <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                  <span className="truncate font-mono">{a.filename || name}</span>
                  <span className="shrink-0 tabular-nums">{tr("{0} 行", [a.body.split("\n").length])}</span>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setWrapLines((v) => !v)}
                    aria-pressed={wrapLines}
                    className={cn("h-7 gap-1.5 rounded-md px-2 text-xs font-normal text-muted-foreground hover:text-foreground", wrapLines && "bg-muted/70 text-foreground")}
                  >
                    <WrapText className="size-3.5" />
                    <span>{wrapLines ? tr("取消换行") : tr("自动换行")}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void copyTextBody()}
                    className="h-7 gap-1.5 rounded-md px-2 text-xs font-normal text-muted-foreground hover:text-foreground"
                  >
                    {copiedBody ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                    <span>{copiedBody ? tr("已复制") : tr("复制")}</span>
                  </Button>
                </div>
              </div>
              <pre className={cn("p-4 font-mono text-xs leading-5", wrapLines ? "[overflow-wrap:anywhere] whitespace-pre-wrap" : "overflow-x-auto whitespace-pre")}>{a.body}</pre>
            </div>
          )
          : (
            <div className="flex max-w-3xl flex-col gap-3">
              {findOpen && (
                <SessionFindBar
                  query={findQuery}
                  onQueryChange={(next) => {
                    setFindQuery(next)
                    setFindIndex(0)
                    const q = next.trim().toLowerCase()
                    if (!q) return
                    const first = a.sections.length
                      ? a.sections.find((s) => s.text.toLowerCase().includes(q))?.id
                      : turns
                        ? turns.findIndex((t) => `${speakerName(t.who)} ${t.text}`.toLowerCase().includes(q)) >= 0
                          ? `turn-${turns.findIndex((t) => `${speakerName(t.who)} ${t.text}`.toLowerCase().includes(q))}`
                          : undefined
                        : undefined
                    if (first) refs.current[first]?.scrollIntoView({ behavior: "smooth", block: "center" })
                  }}
                  matchCount={matchKeys.length}
                  activeIndex={safeFindIndex}
                  onStep={stepFind}
                  onClose={() => {
                    setFindOpen(false)
                    setFindQuery("")
                    setFindIndex(0)
                  }}
                />
              )}
              {a.sections.length ? <div className="flex flex-col gap-3">
                {a.sections.map((s) => (
                  <div
                    key={s.id}
                    ref={(el) => { refs.current[s.id] = el }}
                    className={cn(
                      "-mx-2 flex gap-3 rounded-md px-2 py-0.5 transition-colors duration-300",
                      active === s.id && "bg-muted",
                      activeMatchKey === s.id && "bg-info-soft/50 ring-1 ring-info-border",
                      activeMatchKey !== s.id && matchKeys.includes(s.id) && "bg-muted/60",
                    )}
                  >
                    <span className="w-12 shrink-0 font-mono text-xs leading-6 text-muted-foreground tabular-nums">{clock(s.start_s)}</span>
                    <p className="min-w-0 text-sm leading-6 whitespace-pre-wrap">{s.text}</p>
                  </div>
                ))}
              </div> : turns ? <div className="flex flex-col gap-3">
                {turns.map((t, i) => {
                  const key = `turn-${i}`
                  return (
                    <div
                      key={key}
                      ref={(el) => { refs.current[key] = el }}
                      className={cn(
                        "-mx-2 flex gap-3 rounded-md px-2 py-0.5 transition-colors duration-300",
                        activeMatchKey === key && "bg-info-soft/50 ring-1 ring-info-border",
                        activeMatchKey !== key && matchKeys.includes(key) && "bg-muted/60",
                      )}
                    >
                      <span className="w-12 shrink-0 font-mono text-xs leading-6 text-muted-foreground tabular-nums">{t.at}</span>
                      <p className="min-w-0 text-sm leading-6 whitespace-pre-wrap">{t.who && <span className="mr-2 text-xs text-muted-foreground">{speakerName(t.who)}</span>}{t.text}</p>
                    </div>
                  )
                })}
              </div> : <p ref={(el) => { refs.current.body = el }} className={cn("rounded-md text-sm leading-6 whitespace-pre-wrap", activeMatchKey === "body" && "bg-info-soft/40 p-2 ring-1 ring-info-border")}>{a.body || tr("这份逐字稿没有内容。")}</p>}
            </div>
          )
      ) : <DetailGrid className="gap-x-12 gap-y-8" aside={
        <Facts>
          {file && a.filename && <Prop label={tr("文件名")}><span className="break-all">{a.filename}</span></Prop>}
          <Prop label={tr("类型")}><FactTag className="self-start">{typeOf(a)}</FactTag></Prop>
          {!file && a.duration_s > 0 && <Prop label={tr("时长")}><span className="tabular-nums">{clock(a.duration_s)}</span></Prop>}
          <Prop label={file ? tr("大小") : tr("字数")}><span className="tabular-nums">{size}</span></Prop>
          {a.language && <Prop label={tr("语言")}><span>{languageName(a.language)}</span></Prop>}
          <Prop label={tr("创建于")}><When value={a.created} /></Prop>
        </Facts>
      }>
        {a.summary
          ? <p className="max-w-3xl text-sm leading-6 whitespace-pre-wrap [overflow-wrap:anywhere]">{a.summary}</p>
          : !file && <p className="text-sm text-muted-foreground">{tr("这份逐字稿还没有摘要。")}</p>}
        {/* A file that has no text to show is read where it opens best: one row to take it from. */}
        {file && !a.body && <Section title={tr("文件")}>
          <Panel>
            <PanelRow>
              <FileText className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate text-sm">{a.filename || name}</span>
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{bytes(a.size_bytes ?? 0)}</span>
              {a.download && <Button size="sm" variant="outline" className="-mr-1" asChild><a href={a.download} download><Download data-icon="inline-start" />{tr("下载")}</a></Button>}
            </PanelRow>
          </Panel>
        </Section>}
        {!file && a.sections.length > 1 && <Section title={tr("章节")} hint={tr("{0} 轮对话", [a.sections.length])}>
          <Panel role="list">
            {a.sections.map((s, i) => <PanelRow key={s.id} role="listitem" className="p-0">
              <button type="button" className="flex min-h-12 w-full min-w-0 items-center gap-3 py-2 text-left outline-none focus-visible:underline" onClick={() => jump(s.id)}>
                <span className="w-6 shrink-0 font-mono text-xs text-muted-foreground tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                <span className="shrink-0 text-sm tabular-nums">{clock(s.start_s)}–{clock(s.end_s)}</span>
                <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{s.text}</span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </button>
            </PanelRow>)}
          </Panel>
        </Section>}
        {file && a.versions && a.versions.length > 1 && <Section title={tr("版本")} hint={tr("{0} 个", [a.versions.length])}>
          <Panel role="list">
            {a.versions.map((v) => <PanelRow key={v.id} role="listitem">
              <History className="size-4 shrink-0 text-muted-foreground" />
              <span className="font-mono text-xs">v{v.version}</span>
              <When value={v.created} className="text-xs text-muted-foreground tabular-nums" />
              {v.id === a.id ? <FactTag className="ml-auto bg-background">{tr("当前")}</FactTag>
                : <a href={`/library/${v.id}`} className={cn(ICON_LINK, "ml-auto")}>{tr("查看")}<ArrowRight /></a>}
            </PanelRow>)}
          </Panel>
        </Section>}
      </DetailGrid>}
    </div>
  )
}
