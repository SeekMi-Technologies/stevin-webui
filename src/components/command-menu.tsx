// ⌘K (Ctrl+K), or 搜索 under 新建 in the sidebar: the console's one search. It opens on what needs
// attention, recent sessions and the common actions; the tabs narrow it to one kind of record.
// Typing also finds pages, settings sections, themes and languages. Records come two ways: the
// lists the browser already holds match as you type, and core's GET /api/search answers a moment
// later with everything this person may read. "/" lists the filters, ⌥↵ the selected record's
// actions, and Tab switches to writing a new session.
// A chunk of its own (App loads it on the first open), so the first paint does not pay for it.
import * as React from "react"
import { keepPreviousData, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query"
import { ArrowLeft, ArrowRight, Briefcase, Clock, CornerDownLeft, Ellipsis, ExternalLink, Keyboard, Link2, Shapes, X, CreditCard, FileText, Folder, Gauge, Inbox, Languages, Lightbulb, MessageCircle, MessageSquare, Mic, Monitor, Moon, Plug, Plus, Sparkle, Sun, User, Users, Wrench, Zap, type LucideIcon } from "lucide-react"

import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut } from "@/components/ui/command"
import { CommandCompose } from "@/components/command-compose"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { DialogClose } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Kbd, KbdGroup } from "@/components/ui/kbd"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useTheme } from "@/components/theme-provider"
import { automations as demoAutomations, integrations as demoIntegrations, library as demoLibrary, mcpInstalled as demoMcps, people as demoPeople, skills as demoSkills, tasks as demoTasks } from "@/demo"
import { STATUS_LABEL } from "@/lib/domain-labels"
import { lang, setLang, tr } from "@/i18n"
import { api } from "@/lib/api"
import type { CoreAutomation } from "@/lib/automations"
import { foundRows, matches, mergeFound, SEARCH_KINDS, type Found, type SearchKind, type SearchResponse } from "@/lib/command-search"
import { integrationsListQuery, mcpsInstalledQuery, skillsListQuery } from "@/lib/customize-queries"
import type { Provider } from "@/lib/integrations"
import type { InstalledMcp } from "@/lib/mcps"
import { automationsListQuery, libraryListQuery, libraryPageQuery } from "@/lib/page-queries"
import type { PeopleView } from "@/lib/people"
import { navigate, urlOf } from "@/lib/router"
import { demoListSessions, fetchSessions, getSessionTitle, type SessionListResponse } from "@/lib/sessions"
import { openSettings, type SectionId } from "@/lib/settings-route"
import { skillPath, type SkillsView } from "@/lib/skills"
import type { TaskPage } from "@/lib/tasks"
import { toast } from "@/lib/toast"
import { useSession } from "@/session"

export type PalettePage = { id: string; label: string; icon: LucideIcon }

const SETTINGS: { id: SectionId; label: string; icon: LucideIcon }[] = [
  { id: "account", label: tr("账号"), icon: User },
  { id: "appearance", label: tr("外观"), icon: Sun },
  { id: "identities", label: tr("聊天身份"), icon: MessageCircle },
  { id: "voice", label: tr("通话设置"), icon: Mic },
  { id: "workspace", label: tr("工作区"), icon: Briefcase },
  { id: "models", label: tr("默认模型"), icon: Sparkle },
  { id: "voice-prompts", label: tr("语音提示词"), icon: FileText },
  { id: "plan", label: tr("套餐"), icon: CreditCard },
  { id: "billing", label: tr("用量与限额"), icon: Gauge },
]

const KIND: Record<SearchKind | "integrations", { heading: string; icon: LucideIcon }> = {
  tasks: { heading: tr("活动"), icon: Inbox },
  sessions: { heading: tr("最近对话"), icon: MessageSquare },
  automations: { heading: tr("自动化"), icon: Zap },
  library: { heading: tr("资料库"), icon: Folder },
  people: { heading: tr("成员"), icon: Users },
  integrations: { heading: tr("插件"), icon: Plug },
  skills: { heading: tr("技能"), icon: Lightbulb },
  mcps: { heading: "MCP", icon: Wrench },
}
// The page a record kind lives on: its rows show only while that page is visible.
const KIND_PAGE: Record<SearchKind | "integrations", string> = {
  tasks: "activity", sessions: "sessions", automations: "automations", library: "library",
  people: "people", integrations: "integrations", skills: "skills", mcps: "mcps",
}
const RECORD_KINDS = [...SEARCH_KINDS.slice(0, 5), "integrations", ...SEARCH_KINDS.slice(5)] as (SearchKind | "integrations")[]
type Row = Omit<Found, "kind"> & { kind: SearchKind | "integrations" }

type TabId = "all" | "sessions" | "tasks" | "automations" | "library" | "plugins" | "people"
const TABS: { id: TabId; label: string; kinds: Row["kind"][] }[] = [
  { id: "all", label: tr("全部"), kinds: RECORD_KINDS },
  { id: "sessions", label: tr("对话|分类"), kinds: ["sessions"] },
  { id: "tasks", label: tr("活动"), kinds: ["tasks"] },
  { id: "automations", label: tr("自动化"), kinds: ["automations"] },
  { id: "library", label: tr("资料库"), kinds: ["library"] },
  { id: "plugins", label: tr("插件"), kinds: ["integrations", "skills", "mcps"] },
  { id: "people", label: tr("成员"), kinds: ["people"] },
]

const SEARCH_AFTER_MS = 250
const LOCAL_ROWS = 5
const RECENT_ROWS = 5
const ATTENTION_ROWS = 3
const TAB_ROWS = 20

const taskPage = (filter: string, limit: number) => ({
  queryKey: ["tasks", "palette", filter, limit] as const,
  queryFn: () => api<TaskPage>(`/api/tasks/page?filter=${filter}&limit=${limit}&sort=newest`),
})

// The records shown and matched without a search: what the query cache holds, or the demo's own
// data. A tab reads its own list when it opens; the first tab reads only what waits for approval,
// and the plugins once something is typed: core's search does not cover them.
function useListedRows(live: boolean, userId: string, tab: TabId, searching: boolean, shown: (kind: Row["kind"]) => boolean): { rows: Row[]; attention: Row[]; loading: boolean; failed: boolean } {
  const queries = useQueryClient()
  const on = (kind: Row["kind"], id: TabId) => live && tab === id && shown(kind)
  const review = useQuery({ ...taskPage("review", ATTENTION_ROWS), enabled: live && shown("tasks") && (tab === "all" || tab === "tasks") })
  const taskList = useQuery({ ...taskPage("all", TAB_ROWS), enabled: on("tasks", "tasks") })
  const automationList = useQuery({ ...automationsListQuery, enabled: on("automations", "automations") })
  const libraryList = useQuery({ ...libraryListQuery, enabled: on("library", "library") })
  const pluginList = useQuery({ ...integrationsListQuery(lang), enabled: on("integrations", "plugins") || (live && searching && tab === "all" && shown("integrations")) })
  const skillList = useQuery({ ...skillsListQuery(lang), enabled: on("skills", "plugins") })
  const mcpList = useQuery({ ...mcpsInstalledQuery, enabled: on("mcps", "plugins") })
  const peopleList = useQuery({
    queryKey: ["people", "palette"],
    queryFn: () => api<PeopleView>(`/api/people?limit=${TAB_ROWS}`),
    enabled: on("people", "people"),
  })

  const sessions = live
    ? [
        ...(queries.getQueryData<SessionListResponse>(["sessions", "sidebar", userId])?.sessions ?? []),
        ...(queries.getQueryData<InfiniteData<SessionListResponse>>(["sessions", "list"])?.pages.flatMap((p) => p.sessions) ?? []),
      ]
    : demoListSessions(null, 50).sessions
  const automations = live
    ? ((automationList.data as { automations: CoreAutomation[] } | undefined)?.automations ?? []).map((a) => ({ id: a.id, title: a.title }))
    : demoAutomations.map((a) => ({ id: String(a.id), title: a.name }))
  const plugins = live
    ? ((pluginList.data as { integrations: Provider[] } | undefined)?.integrations ?? []).map((p) => ({ id: p.id, title: p.title, hint: p.description }))
    : demoIntegrations.map((p) => ({ id: p.id, title: p.name, hint: p.desc }))
  const skillsView = skillList.data as SkillsView | undefined
  const skills = live
    ? [...(skillsView?.team ?? []), ...(skillsView?.mine ?? [])].map((s) => ({ path: skillPath(s), title: s.name, hint: s.blurb }))
    : demoSkills.filter((s) => s.section !== "others").map((s) => ({ path: skillPath({ publisher: s.section === "mine" ? "person" : "team", name: s.name }), title: s.name, hint: s.what }))
  const mcps = live
    ? ((mcpList.data as { resources: InstalledMcp[] } | undefined)?.resources ?? []).map((m) => ({ id: m.resource_id, title: m.title }))
    : demoMcps.map((m) => ({ id: String(m.id), title: m.name }))
  const waiting = live
    ? (review.data?.tasks ?? []).map((t) => ({ id: t.id, title: t.title }))
    : demoTasks.filter((t) => t.status === "review").map((t) => ({ id: String(t.id), title: t.title }))
  const tasks = live
    ? (taskList.data?.tasks ?? []).map((t) => ({ id: t.id, title: t.title }))
    : demoTasks.map((t) => ({ id: String(t.id), title: t.title }))

  const taskRow = (t: { id: string; title: string }, hint?: string): Row => ({ key: `tasks:${t.id}`, kind: "tasks", label: t.title, hint: hint ?? `#${t.id}`, route: `activity/${encodeURIComponent(t.id)}` })
  const rows: Row[] = []
  const seen = new Set<string>()
  for (const s of sessions) {
    if (seen.has(s.session_id)) continue
    seen.add(s.session_id)
    rows.push({ key: `sessions:${s.session_id}`, kind: "sessions", label: getSessionTitle(s.session_id, s.title), route: `sessions/${encodeURIComponent(s.session_id)}` })
  }
  for (const t of tasks) rows.push(taskRow(t))
  for (const a of automations) rows.push({ key: `automations:${a.id}`, kind: "automations", label: a.title, route: `automations/${encodeURIComponent(a.id)}` })
  if (live) {
    rows.push(...foundRows({
      library: (libraryList.data?.artifacts ?? []).map((l) => ({ id: l.id, kind: l.kind, title: l.title, filename: l.filename, person_name: l.person_name })),
      people: (peopleList.data?.people ?? []).map((p) => ({ id: p.id, name: p.name, role: p.role, email: p.email ?? undefined })),
    }))
  } else {
    for (const l of demoLibrary) rows.push({ key: `library:${l.id}`, kind: "library", label: l.name, hint: l.owner, route: `library/${l.id}` })
    for (const p of demoPeople) rows.push({ key: `people:${p.email}`, kind: "people", label: p.name, hint: p.email, route: "people", search: `?q=${encodeURIComponent(p.email)}` })
  }
  for (const p of plugins) rows.push({ key: `integrations:${p.id}`, kind: "integrations", label: p.title, hint: p.hint, route: `integrations/${p.id}` })
  for (const s of skills) rows.push({ key: `skills:${s.path}`, kind: "skills", label: s.title, hint: s.hint, route: `skills/${s.path}` })
  for (const m of mcps) rows.push({ key: `mcps:${m.id}`, kind: "mcps", label: m.title || m.id, route: `mcps/${m.id}` })
  const asked = tab === "all" ? [] : [taskList, automationList, libraryList, pluginList, skillList, mcpList, peopleList]
  return {
    rows,
    attention: waiting.slice(0, ATTENTION_ROWS).map((t) => taskRow(t, STATUS_LABEL.review)),
    loading: asked.some((query) => query.isLoading),
    failed: asked.some((query) => query.isError),
  }
}

// Enter on a focused control must not also open the selected row.
const keepEnter = (e: React.KeyboardEvent) => { if (e.key === "Enter") e.stopPropagation() }

type Owner = { id: string; name: string }
type Since = { days: number; label: string }
const SINCE: Since[] = [
  { days: 1, label: tr("今天") },
  { days: 7, label: tr("近 7 天") },
  { days: 30, label: tr("近 30 天") },
]
const DATED: Row["kind"][] = ["sessions", "tasks", "library"]
const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform)

const sinceStart = (days: number) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - days + 1); return d.getTime() }
const inRange = (at: string | null | undefined, since?: Since) => !since || (!!at && Date.parse(at) >= sinceStart(since.days))
// The demo's tasks carry a written day, not a time.
const demoInRange = (day: string, since?: Since) => !since || day.startsWith(tr("今天")) || (since.days > 1 && day.startsWith(tr("昨天"))) || since.days >= 30

// The newest records an owner or a date leaves. Core narrows by owner and text; its lists are
// newest first, so the date only cuts their tail. Only library records have an owner to filter by.
function useFilteredRows(live: boolean, q: string, owner: Owner | undefined, since: Since | undefined, shown: (kind: Row["kind"]) => boolean, hits: SearchResponse | undefined) {
  const on = live && !!(owner || since)
  const library = useQuery({ ...libraryPageQuery({ page: 1, limit: TAB_ROWS, q, sort: "newest", kind: "", owner: owner?.id ?? "" }), enabled: on && shown("library") })
  const tasks = useQuery({
    queryKey: ["tasks", "palette", "dated", q],
    queryFn: () => api<TaskPage>(`/api/tasks/page?filter=all&limit=${TAB_ROWS}&sort=newest&q=${encodeURIComponent(q)}`),
    enabled: on && !owner && shown("tasks"),
  })
  const sessions = useQuery({ queryKey: ["sessions", "palette"], queryFn: () => fetchSessions(null, TAB_ROWS), enabled: on && !owner && shown("sessions") })
  const sessionRow = (s: { session_id: string; title: string }): Row => ({ key: `sessions:${s.session_id}`, kind: "sessions", label: getSessionTitle(s.session_id, s.title), route: `sessions/${encodeURIComponent(s.session_id)}` })
  const asked = [library, tasks, sessions]
  let rows: Row[] = []
  if (live) {
    rows = foundRows({
      library: (library.data?.artifacts ?? []).filter((l) => inRange(l.created, since)),
      tasks: owner ? [] : (tasks.data?.tasks ?? []).filter((t) => inRange(t.created, since)),
      sessions: owner || !q ? [] : (hits?.groups.sessions ?? []).filter((s) => inRange(s.created, since)),
    })
    // Message hits do not cover titles, so the recent sessions are matched by title here.
    if (!owner) rows.unshift(...(sessions.data?.sessions ?? []).filter((s) => inRange(s.last_at, since)).map(sessionRow).filter((row) => matches(q, row.label)))
  } else {
    for (const l of demoLibrary) if ((!owner || l.owner === owner.id) && (!since || l.created[0] < since.days)) rows.push({ key: `library:${l.id}`, kind: "library", label: l.name, hint: l.owner, route: `library/${l.id}` })
    if (!owner) {
      for (const t of demoTasks) if (demoInRange(t.day, since)) rows.push({ key: `tasks:${t.id}`, kind: "tasks", label: t.title, hint: `#${t.id}`, route: `activity/${t.id}` })
      rows.push(...demoListSessions(null, 50).sessions.filter((s) => inRange(s.last_at, since)).map(sessionRow))
    }
    rows = rows.filter((row) => matches(q, row.label, row.hint))
  }
  return { rows, loading: asked.some((query) => query.isLoading), failed: asked.some((query) => query.isError) }
}

function useDebounced(value: string, ms: number): string {
  const [late, setLate] = React.useState(value)
  React.useEffect(() => {
    const timer = setTimeout(() => setLate(value), ms)
    return () => clearTimeout(timer)
  }, [value, ms])
  return late
}

function Palette({ pages, close }: { pages: PalettePage[]; close: () => void }) {
  const [composing, setComposing] = React.useState(false)
  const [draft, setDraft] = React.useState("")
  const [text, setText] = React.useState("")
  if (composing) return <CommandCompose text={draft} onTextChange={setDraft} onSearch={() => setComposing(false)} close={close} />
  return <PaletteSearch pages={pages} close={close} text={text} setText={setText} compose={(q) => { setDraft((d) => d || q); setComposing(true) }} />
}

function PaletteSearch({ pages, close, text, setText, compose }: { pages: PalettePage[]; close: () => void; text: string; setText: (text: string) => void; compose: (q: string) => void }) {
  const { setTheme } = useTheme()
  const { live, me, visible, can } = useSession()
  const input = React.useRef<HTMLInputElement>(null)
  const list = React.useRef<HTMLDivElement>(null)
  const [tab, setTab] = React.useState<TabId>("all")
  const [selected, setSelected] = React.useState("")
  const [owner, setOwner] = React.useState<Owner>()
  const [since, setSince] = React.useState<Since>()
  const [onlyActions, setOnlyActions] = React.useState(false)
  const [picking, setPicking] = React.useState<"owner" | "date" | "type">()
  const [menuFor, setMenuFor] = React.useState("")
  const filtered = !!(owner || since)
  // A Chinese input method types 、 for the / key.
  const slash = !picking && /^[/、]/.test(text)
  const choosing = slash || !!picking
  const q = choosing ? "" : text.trim()
  const asked = useDebounced(q, SEARCH_AFTER_MS)
  // Every record kind is gated by its page as /api/me has it now: a permission narrowed since
  // these were cached (or since core's answer) must not leave their titles searchable here.
  const kindShown = (kind: Row["kind"]) => visible(KIND_PAGE[kind])
  const filterable = (kind: Row["kind"]) => owner ? kind === "library" : !since || DATED.includes(kind)
  const tabs = TABS.filter((t) => t.id === "all" || (!onlyActions && t.kinds.some((kind) => kindShown(kind) && filterable(kind))))
  const { kinds } = TABS.find((t) => t.id === tab)!
  const all = tab === "all"
  const listed = useListedRows(live, me.user.id, tab, asked.length > 0, kindShown)
  const perKind = all ? LOCAL_ROWS : TAB_ROWS
  // Core's answer for the text as it stood a moment ago; the last answer stays while the next
  // one is on its way, so the list does not blink between keystrokes.
  const remote = useQuery({
    // Core picks a skill's description by ?lang=, so the language is part of the answer.
    queryKey: ["search", asked, lang, perKind],
    queryFn: () => api<SearchResponse>(`/api/search?q=${encodeURIComponent(asked)}&limit=${perKind}&lang=${lang}`),
    enabled: live && asked.length > 0 && !owner && !onlyActions,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
    retry: false,
  })
  const run = (fn: () => void) => { close(); fn() }
  const show = (label: string, ...more: (string | undefined)[]) => matches(q, label, ...more)

  // Pages, settings, themes and languages list only once something is typed.
  const plain = all && !filtered && !onlyActions
  const pageRows = !plain || !q ? [] : pages.filter((p) => visible(p.id) && show(p.label, p.id))
  // The settings dialog's own rule: default models and voice prompts need models:write.
  const settingShown = (id: SectionId) => id === "voice-prompts" ? live && can("models:write") : id !== "models" || !live || can("models:write")
  const settingRows = !plain || !q ? [] : SETTINGS.filter((s) => settingShown(s.id) && show(s.label, tr("设置")))
  const actions = !plain && !onlyActions ? [] : [
    visible("new") && { key: "new-chat", label: tr("新建对话"), icon: Plus, more: "new chat", go: () => navigate("new") },
    visible("automations") && can("tasks:write") && { key: "new-automation", label: tr("新建自动化"), icon: Zap, more: "new automation", go: () => navigate("automations/new") },
    { key: "light", label: tr("浅色"), icon: Sun, more: `${tr("外观")} ${tr("主题")} theme light`, go: () => setTheme("light") },
    { key: "dark", label: tr("深色"), icon: Moon, more: `${tr("外观")} ${tr("主题")} theme dark`, go: () => setTheme("dark") },
    { key: "system", label: tr("跟随系统"), icon: Monitor, more: `${tr("外观")} ${tr("主题")} theme system`, go: () => setTheme("system") },
    { key: "zh", label: "中文", icon: Languages, more: `${tr("语言")} language chinese`, go: () => setLang("zh") },
    { key: "en", label: "English", icon: Languages, more: `${tr("语言")} language 英文`, go: () => setLang("en") },
  ].filter((a) => !!a).filter((a) => q || onlyActions ? show(a.label, a.more) : a.key.startsWith("new-"))

  const local = listed.rows.filter((row) => kinds.includes(row.kind) && kindShown(row.kind) && show(row.label, row.hint))
  // Only core's answer for the text as it stands: an older one would let Enter open a row
  // from the previous query while the next is on its way.
  const current = !!remote.data && asked === q && remote.data.q === q
  const fromCore = q && live && current ? foundRows(remote.data!.groups).filter((row) => kinds.includes(row.kind) && kindShown(row.kind)) : []
  const narrowed = useFilteredRows(live, asked, owner, since, kindShown, current ? remote.data : undefined)
  const special = filtered || onlyActions
  const attention = !special && !q && (all || tab === "tasks") && kindShown("tasks") ? listed.attention : []
  const recent = q || special ? [] : all
    ? local.filter((row) => row.kind === "sessions").slice(0, RECENT_ROWS)
    : kinds.length === 1 ? local.filter((row) => !attention.some((a) => a.key === row.key)).slice(0, TAB_ROWS) : []
  const records = onlyActions || (!filtered && !q && (all || kinds.length === 1)) ? [] : RECORD_KINDS.map((kind) => {
    if (filtered) {
      const rows = asked !== q || !kinds.includes(kind) || !kindShown(kind) ? [] : narrowed.rows.filter((row) => row.kind === kind)
      // Records and message hits (the rows with a search) are capped apart, so neither crowds out the other.
      return { kind, rows: [...rows.filter((row) => !row.search).slice(0, perKind), ...rows.filter((row) => row.search).slice(0, perKind)] }
    }
    const mine = local.filter((row) => row.kind === kind).slice(0, perKind) as Found[]
    const theirs = fromCore.filter((row) => row.kind === kind)
    return { kind, rows: mergeFound(mine, theirs) as Row[] }
  }).filter((group) => group.rows.length > 0)
  const waiting = live && !onlyActions && (filtered ? asked !== q || narrowed.loading || remote.isFetching : q ? asked !== q || remote.isFetching : listed.loading)
  const failed = !onlyActions && (filtered ? narrowed.failed || remote.isError : q ? remote.isError : listed.failed)
  const nothing = !pageRows.length && !settingRows.length && !actions.length && !records.length && !attention.length && !recent.length

  const ownerList = useQuery({ ...libraryListQuery, enabled: live && picking === "owner" })
  const owners: Owner[] = live
    ? (ownerList.data?.facets.owners ?? []).map((o) => ({ id: o.id, name: o.name || o.id }))
    : [...new Set(demoLibrary.map((l) => l.owner))].map((name) => ({ id: name, name }))
  const pick = (next: () => void) => () => { next(); setText(""); setSelected(""); input.current?.focus() }
  const reset = () => { setOwner(undefined); setSince(undefined); setOnlyActions(false) }
  const options = slash
    ? [
        kindShown("library") && { key: "owner", icon: User, label: tr("所有者"), go: () => setPicking("owner") },
        DATED.some(kindShown) && { key: "date", icon: Clock, label: tr("日期"), go: () => setPicking("date") },
        { key: "type", icon: Shapes, label: tr("类型"), go: () => setPicking("type") },
        { key: "actions", icon: Keyboard, label: tr("操作"), go: () => { reset(); setTab("all"); setOnlyActions(true) } },
      ].filter((o) => !!o)
    : picking === "owner" ? owners.map((o) => ({ key: o.id, icon: User, label: o.name, go: () => { setPicking(undefined); setOnlyActions(false); setOwner(o); if (tab !== "library") setTab("all") } }))
    : picking === "date" ? SINCE.map((d) => ({ key: String(d.days), icon: Clock, label: d.label, go: () => { setPicking(undefined); setOnlyActions(false); setSince(d); if (!kinds.every((kind) => DATED.includes(kind))) setTab("all") } }))
    : picking === "type" ? TABS.filter((t) => t.kinds.some(kindShown)).map((t) => ({ key: t.id, icon: t.id === "all" ? Shapes : KIND[t.kinds[0]].icon, label: t.label, go: () => {
        setPicking(undefined); setOnlyActions(false)
        if (t.id !== "all" && t.id !== "library") setOwner(undefined)
        if (t.id !== "all" && !DATED.includes(t.kinds[0])) setSince(undefined)
        setTab(t.id)
      } }))
    : []
  const shownOptions = options.filter((o) => matches(slash ? text.slice(1) : text, o.label, o.key))
  const chips = [
    owner && { key: "owner", label: owner.name, clear: () => setOwner(undefined) },
    since && { key: "date", label: since.label, clear: () => setSince(undefined) },
    onlyActions && { key: "actions", label: tr("操作"), clear: () => setOnlyActions(false) },
    picking && { key: "picking", label: { owner: tr("所有者"), date: tr("日期"), type: tr("类型") }[picking], clear: () => setPicking(undefined) },
  ].filter((c) => !!c)

  // Changing the tab or loading its list replaces the rows: Enter must always have one to open.
  const values = choosing ? shownOptions.map((o) => `option:${o.key}`) : [
    ...attention.map((r) => r.key), ...recent.map((r) => r.key), ...pageRows.map((p) => `page:${p.id}`), ...actions.map((a) => `action:${a.key}`),
    ...settingRows.map((s) => `settings:${s.id}`), ...records.flatMap((g) => g.rows.map((r) => r.key)),
  ]
  const value = values.includes(selected) ? selected : values[0] ?? ""

  const selectedRow = choosing ? undefined : [...attention, ...recent, ...records.flatMap((g) => g.rows)].find((row) => row.key === value)
  const mayCompose = visible("new") && can("tasks:write")

  const choose = (id: TabId) => {
    if (choosing) { setPicking(undefined); setText("") }
    setTab(id)
    setSelected("")
    if (list.current) list.current.scrollTop = 0
    input.current?.focus()
  }
  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === "Enter" && e.altKey) { e.preventDefault(); if (selectedRow) setMenuFor(selectedRow.key); return }
    if (e.key === "Tab" && !e.shiftKey && mayCompose) { e.preventDefault(); compose(q); return }
    if (e.key === "Backspace" && !text && chips.length) { chips[chips.length - 1].clear(); return }
    // ← and → change the tab when the caret has nowhere left to go in that direction.
    if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return
    const { selectionStart, selectionEnd, value } = e.currentTarget
    const step = e.key === "ArrowRight" ? 1 : -1
    if (selectionStart !== selectionEnd || selectionStart !== (step === 1 ? value.length : 0)) return
    e.preventDefault()
    choose(tabs[(tabs.findIndex((t) => t.id === tab) + step + tabs.length) % tabs.length].id)
  }

  const item = (value: string, Icon: LucideIcon, label: string, go: () => void, hint?: string, menu?: React.ReactNode) => (
    <CommandItem key={value} value={value} onSelect={() => run(go)} className="h-9 gap-2.5 px-2.5">
      <Icon /><span className="min-w-0 flex-1 truncate">{label}</span>
      {hint && <span className="max-w-[45%] shrink-0 truncate text-xs text-muted-foreground">{hint}</span>}
      {menu}
      <CommandShortcut className="ml-0 hidden group-data-selected/command-item:inline-flex"><Kbd className="bg-background"><CornerDownLeft /></Kbd></CommandShortcut>
    </CommandItem>
  )
  const openRow = (row: Row) => navigate(row.route, { search: row.search })
  const copyRow = async (row: Row) => {
    try {
      await navigator.clipboard.writeText(window.location.origin + urlOf(row.route, row.search))
      toast.success(tr("已复制链接"))
    } catch { toast.error(tr("复制失败，请重试")) }
  }
  // The menu lives inside its row: its keys and clicks must not reach the row or the list.
  const rowMenu = (row: Row) => (value === row.key || menuFor === row.key) && (
    <DropdownMenu open={menuFor === row.key} onOpenChange={(open) => setMenuFor(open ? row.key : "")}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-xs" tabIndex={-1} aria-label={tr("更多操作")} onClick={(e) => e.stopPropagation()}><Ellipsis /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} onCloseAutoFocus={(e) => { e.preventDefault(); input.current?.focus() }}>
        <DropdownMenuItem onSelect={() => run(() => openRow(row))}><CornerDownLeft />{tr("打开")}</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => window.open(urlOf(row.route, row.search), "_blank", "noopener")}><ExternalLink />{tr("在新标签页打开")}</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void copyRow(row)}><Link2 />{tr("复制链接")}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
  const recordItem = (row: Row) => item(row.key, KIND[row.kind].icon, row.label, () => openRow(row), row.hint, rowMenu(row))

  return (
    <Command shouldFilter={false} loop value={value} onValueChange={setSelected} className="p-0">
      <div className="border-b px-3 pt-2 pb-2.5">
        <div className="flex items-center gap-1.5">
          {chips.map((c) => (
            <Badge key={c.key} variant="secondary" className="max-w-32 shrink-0 gap-1 pr-1">
              <span className="truncate">{c.label}</span>
              <button type="button" aria-label={tr("移除筛选")} onKeyDown={keepEnter} onClick={() => { c.clear(); input.current?.focus() }} className="rounded-full hover:text-foreground"><X className="size-3" /></button>
            </Badge>
          ))}
          <CommandInput autoFocus ref={input} value={text} onValueChange={setText} onKeyDown={onKeyDown} placeholder={picking ? tr("选择筛选条件…") : tr("搜索页面、对话、自动化、资料…")} wrapperClassName="min-w-0 flex-1 p-0" />
          <DialogClose asChild><Button variant="ghost" size="icon-sm" onKeyDown={keepEnter} aria-label={tr("关闭")}><X /></Button></DialogClose>
        </div>
        <Tabs value={tab} onValueChange={(id) => choose(id as TabId)} onKeyDown={keepEnter} className="mt-2 min-w-0">
          <TabsList variant="line" aria-label={tr("类型")} className="max-w-full justify-start overflow-x-auto p-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {tabs.map((t) => (
              <TabsTrigger key={t.id} value={t.id} aria-controls={undefined} className="h-7 flex-none rounded-lg px-2.5 after:hidden group-data-[variant=line]/tabs-list:data-active:bg-muted dark:group-data-[variant=line]/tabs-list:data-active:bg-muted">{t.label}</TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>
      <CommandList ref={list} className="h-[min(31rem,60vh)] max-h-none p-1.5">
        {choosing ? <>
          {shownOptions.length > 0 && <CommandGroup>
            {shownOptions.map((o) => (
              <CommandItem key={o.key} value={`option:${o.key}`} onSelect={pick(o.go)} className="h-9 gap-2.5 px-2.5">
                <o.icon />
                {slash ? <span className="flex flex-1 items-center gap-2">{tr("筛选|按")}<Badge variant="secondary">{o.label}</Badge></span> : <span className="min-w-0 flex-1 truncate">{o.label}</span>}
                <CommandShortcut className="ml-0 hidden group-data-selected/command-item:inline-flex"><Kbd className="bg-background"><CornerDownLeft /></Kbd></CommandShortcut>
              </CommandItem>
            ))}
          </CommandGroup>}
          {picking === "owner" && ownerList.isLoading
            ? <div role="status" className="flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground"><Spinner className="size-3.5" />{tr("加载中…")}</div>
            : !shownOptions.length && <CommandEmpty>{picking === "owner" && ownerList.isError ? tr("搜索失败") : tr("没有找到。")}</CommandEmpty>}
        </> : <>
          {nothing && !waiting && <CommandEmpty>{failed ? tr("搜索失败") : tr("没有找到。")}</CommandEmpty>}
          {attention.length > 0 && <CommandGroup heading={tr("需要处理")}>{attention.map(recordItem)}</CommandGroup>}
          {recent.length > 0 && <CommandGroup heading={tab === "people" ? tr("成员") : tr("最近")}>{recent.map(recordItem)}</CommandGroup>}
          {pageRows.length > 0 && <CommandGroup heading={tr("页面")}>{pageRows.map((p) => item(`page:${p.id}`, p.icon, p.label, () => navigate(p.id)))}</CommandGroup>}
          {actions.length > 0 && <CommandGroup heading={tr("操作")}>{actions.map((a) => item(`action:${a.key}`, a.icon, a.label, a.go))}</CommandGroup>}
          {settingRows.length > 0 && <CommandGroup heading={tr("设置")}>{settingRows.map((s) => item(`settings:${s.id}`, s.icon, s.label, () => openSettings(s.id)))}</CommandGroup>}
          {records.map(({ kind, rows }) => <CommandGroup key={kind} heading={KIND[kind].heading}>{rows.map(recordItem)}</CommandGroup>)}
          {waiting && <div role="status" className="flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground"><Spinner className="size-3.5" />{q ? tr("搜索中…") : tr("加载中…")}</div>}
          {!waiting && failed && !nothing && <div role="status" className="px-3 py-2 text-xs text-muted-foreground">{tr("搜索失败")}</div>}
        </>}
      </CommandList>
      <div aria-hidden="true" className="flex items-center gap-5 border-t px-4 py-2.5 text-xs text-muted-foreground max-sm:hidden">
        <span className="flex items-center gap-1.5">{tr("关闭")}<Kbd>Esc</Kbd></span>
        <span className="flex items-center gap-1.5">{tr("切换类型")}<KbdGroup><Kbd><ArrowLeft /></Kbd><Kbd><ArrowRight /></Kbd></KbdGroup></span>
        <span className="flex items-center gap-1.5">{tr("筛选")}<Kbd>/</Kbd></span>
        {selectedRow && <span className="flex items-center gap-1.5">{tr("操作")}<KbdGroup><Kbd>{IS_MAC ? "⌥" : "Alt"}</Kbd><Kbd><CornerDownLeft /></Kbd></KbdGroup></span>}
        {mayCompose && <span className="ml-auto flex items-center gap-1.5">{tr("写消息")}<Kbd>Tab</Kbd></span>}
      </div>
    </Command>
  )
}

export default function CommandMenu({ open, onOpenChange, pages }: { open: boolean; onOpenChange: (open: boolean) => void; pages: PalettePage[] }) {
  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title={tr("搜索")} description={tr("搜索页面、内容和操作")} className="top-1/2 -translate-y-1/2 sm:max-w-2xl">
      {/* Mounted per opening: the palette starts empty each time. */}
      {open && <Palette pages={pages} close={() => onOpenChange(false)} />}
    </CommandDialog>
  )
}
