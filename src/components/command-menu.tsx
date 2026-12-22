// ⌘K (Ctrl+K), or 搜索 at the top of the sidebar: the console's one search. Jump to a page or a
// settings section, start something new, switch theme or language, or open a record. Records
// come two ways: the lists the browser already holds (最近对话, 自动化, 插件, 技能, MCP) match as you
// type, and core's GET /api/search answers a moment later with everything this person may read.
// A chunk of its own (App loads it on the first open), so the first paint does not pay for it.
import * as React from "react"
import { keepPreviousData, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query"
import { Briefcase, CreditCard, FileText, Folder, Gauge, Inbox, Languages, Lightbulb, MessageCircle, MessageSquare, Mic, Monitor, Moon, Plug, Plus, Sparkle, Sun, User, Users, Wrench, Zap, type LucideIcon } from "lucide-react"

import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from "@/components/ui/command"
import { Spinner } from "@/components/ui/spinner"
import { useTheme } from "@/components/theme-provider"
import { automations as demoAutomations, integrations as demoIntegrations, mcpInstalled as demoMcps, skills as demoSkills } from "@/data"
import { lang, setLang, tr } from "@/i18n"
import { api } from "@/lib/api"
import type { CoreAutomation } from "@/lib/automations"
import { foundRows, matches, mergeFound, SEARCH_KINDS, type Found, type SearchKind, type SearchResponse } from "@/lib/command-search"
import { integrationsListQuery, mcpsInstalledQuery, skillsListQuery } from "@/lib/customize-queries"
import type { Provider } from "@/lib/integrations"
import type { InstalledMcp } from "@/lib/mcps"
import { automationsListQuery } from "@/lib/page-queries"
import { navigate } from "@/lib/router"
import { demoListSessions, getSessionTitle, type SessionListResponse } from "@/lib/sessions"
import { openSettings, type SectionId } from "@/lib/settings-route"
import { skillPath, type SkillsView } from "@/lib/skills"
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

const SEARCH_AFTER_MS = 250
const LOCAL_ROWS = 5

// The records the browser already has: what the sidebar and the list pages asked core for (the
// query cache), or the demo's own data. Nothing is fetched for this.
function useCachedRows(live: boolean): Row[] {
  const queries = useQueryClient()
  return React.useMemo(() => {
    const sessions = live
      ? [
          ...(queries.getQueryData<SessionListResponse>(["sessions", "sidebar"])?.sessions ?? []),
          ...(queries.getQueryData<InfiniteData<SessionListResponse>>(["sessions", "list"])?.pages.flatMap((p) => p.sessions) ?? []),
        ]
      : demoListSessions(null, 50).sessions
    const automations = live
      ? (queries.getQueryData<{ automations: CoreAutomation[] }>(automationsListQuery.queryKey)?.automations ?? []).map((a) => ({ id: a.id, title: a.title }))
      : demoAutomations.map((a) => ({ id: String(a.id), title: a.name }))
    const plugins = live
      ? (queries.getQueryData<{ integrations: Provider[] }>(integrationsListQuery(lang).queryKey)?.integrations ?? []).map((p) => ({ id: p.id, title: p.title, hint: p.description }))
      : demoIntegrations.map((p) => ({ id: p.id, title: p.name, hint: p.desc }))
    const skillsView = live ? queries.getQueryData<SkillsView>(skillsListQuery(lang).queryKey) : undefined
    const skills = live
      ? [...(skillsView?.team ?? []), ...(skillsView?.mine ?? [])].map((s) => ({ path: skillPath(s), title: s.name, hint: s.blurb }))
      : demoSkills.map((s) => ({ path: String(s.id), title: s.name, hint: s.what }))
    const mcps = live
      ? (queries.getQueryData<{ resources: InstalledMcp[] }>(mcpsInstalledQuery.queryKey)?.resources ?? []).map((m) => ({ id: m.resource_id, title: m.title }))
      : demoMcps.map((m) => ({ id: String(m.id), title: m.name }))
    const rows: Row[] = []
    const seen = new Set<string>()
    for (const s of sessions) {
      if (seen.has(s.session_id)) continue
      seen.add(s.session_id)
      rows.push({ key: `sessions:${s.session_id}`, kind: "sessions", label: getSessionTitle(s.session_id, s.title), route: `sessions/${encodeURIComponent(s.session_id)}` })
    }
    for (const a of automations) rows.push({ key: `automations:${a.id}`, kind: "automations", label: a.title, route: `automations/${encodeURIComponent(a.id)}` })
    for (const p of plugins) rows.push({ key: `integrations:${p.id}`, kind: "integrations", label: p.title, hint: p.hint, route: `integrations/${p.id}` })
    for (const s of skills) rows.push({ key: `skills:${s.path}`, kind: "skills", label: s.title, hint: s.hint, route: `skills/${s.path}` })
    for (const m of mcps) rows.push({ key: `mcps:${m.id}`, kind: "mcps", label: m.title || m.id, route: `mcps/${m.id}` })
    return rows
  }, [live, queries])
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
  const { setTheme } = useTheme()
  const { live, visible, can } = useSession()
  const [text, setText] = React.useState("")
  const q = text.trim()
  const asked = useDebounced(q, SEARCH_AFTER_MS)
  const cached = useCachedRows(live)
  // Core's answer for the text as it stood a moment ago; the last answer stays while the next
  // one is on its way, so the list does not blink between keystrokes.
  const remote = useQuery({
    // Core picks a skill's description by ?lang=, so the language is part of the answer.
    queryKey: ["search", asked, lang],
    queryFn: () => api<SearchResponse>(`/api/search?q=${encodeURIComponent(asked)}&limit=5&lang=${lang}`),
    enabled: live && asked.length > 0,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
    retry: false,
  })
  const run = (fn: () => void) => { close(); fn() }
  const show = (label: string, ...more: (string | undefined)[]) => matches(q, label, ...more)

  const pageRows = pages.filter((p) => visible(p.id) && show(p.label, p.id))
  // The settings dialog's own rule: default models and voice prompts need models:write.
  const settingShown = (id: SectionId) => id === "voice-prompts" ? live && can("models:write") : id !== "models" || !live || can("models:write")
  const settingRows = SETTINGS.filter((s) => settingShown(s.id) && show(s.label, tr("设置")))
  const actions = [
    visible("new") && { key: "new-chat", label: tr("新建对话"), icon: Plus, more: "new chat", go: () => navigate("new") },
    visible("automations") && can("tasks:write") && { key: "new-automation", label: tr("新建自动化"), icon: Zap, more: "new automation", go: () => navigate("automations/new") },
    { key: "light", label: tr("浅色"), icon: Sun, more: `${tr("外观")} ${tr("主题")} theme light`, go: () => setTheme("light") },
    { key: "dark", label: tr("深色"), icon: Moon, more: `${tr("外观")} ${tr("主题")} theme dark`, go: () => setTheme("dark") },
    { key: "system", label: tr("跟随系统"), icon: Monitor, more: `${tr("外观")} ${tr("主题")} theme system`, go: () => setTheme("system") },
    { key: "zh", label: "中文", icon: Languages, more: `${tr("语言")} language chinese`, go: () => setLang("zh") },
    { key: "en", label: "English", icon: Languages, more: `${tr("语言")} language 英文`, go: () => setLang("en") },
  ].filter((a) => !!a).filter((a) => show(a.label, a.more))

  // Records list only once something is typed, so the empty palette stays short.
  // Every record kind is gated by its page as /api/me has it now: a permission narrowed since
  // these were cached (or since core's answer) must not leave their titles searchable here.
  const kindShown = (kind: Row["kind"]) => visible(KIND_PAGE[kind])
  const local = q ? cached.filter((row) => kindShown(row.kind) && show(row.label, row.hint)) : []
  // Only core's answer for the text as it stands: an older one would let Enter open a row
  // from the previous query while the next is on its way.
  const current = !!remote.data && asked === q && remote.data.q === q
  const fromCore = q && live && current ? foundRows(remote.data!.groups).filter((row) => kindShown(row.kind)) : []
  const records = RECORD_KINDS.map((kind) => {
    const mine = local.filter((row) => row.kind === kind).slice(0, LOCAL_ROWS) as Found[]
    const theirs = fromCore.filter((row) => row.kind === kind)
    return { kind, rows: mergeFound(mine, theirs) as Row[] }
  }).filter((group) => group.rows.length > 0)
  const waiting = live && q.length > 0 && (asked !== q || remote.isFetching)
  const nothing = !pageRows.length && !settingRows.length && !actions.length && !records.length

  return (
    <Command shouldFilter={false} loop>
      <CommandInput value={text} onValueChange={setText} placeholder={tr("搜索页面、对话、自动化、资料…")} />
      <CommandList className="max-h-[min(24rem,60vh)]">
        {nothing && !waiting && <CommandEmpty>{remote.isError ? tr("搜索失败") : tr("没有找到。")}</CommandEmpty>}
        {pageRows.length > 0 && <CommandGroup heading={tr("页面")}>
          {pageRows.map((p) => <CommandItem key={p.id} value={`page:${p.id}`} onSelect={() => run(() => navigate(p.id))}><p.icon />{p.label}</CommandItem>)}
        </CommandGroup>}
        {actions.length > 0 && <CommandGroup heading={tr("操作")}>
          {actions.map((a) => <CommandItem key={a.key} value={`action:${a.key}`} onSelect={() => run(a.go)}><a.icon />{a.label}</CommandItem>)}
        </CommandGroup>}
        {settingRows.length > 0 && <CommandGroup heading={tr("设置")}>
          {settingRows.map((s) => <CommandItem key={s.id} value={`settings:${s.id}`} onSelect={() => run(() => openSettings(s.id))}><s.icon />{s.label}</CommandItem>)}
        </CommandGroup>}
        {records.length > 0 && <CommandSeparator />}
        {records.map(({ kind, rows }) => {
          const { heading, icon: Icon } = KIND[kind]
          return (
            <CommandGroup key={kind} heading={heading}>
              {rows.map((row) => (
                <CommandItem key={row.key} value={row.key} onSelect={() => run(() => navigate(row.route, { search: row.search }))}>
                  <Icon /><span className="truncate">{row.label}</span>
                  {row.hint && <span className="ml-auto max-w-[45%] shrink-0 truncate text-xs text-muted-foreground">{row.hint}</span>}
                </CommandItem>
              ))}
            </CommandGroup>
          )
        })}
        {waiting && <div role="status" className="flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground"><Spinner className="size-3.5" />{tr("搜索中…")}</div>}
        {!waiting && remote.isError && !nothing && q && <div role="status" className="px-3 py-2 text-xs text-muted-foreground">{tr("搜索失败")}</div>}
      </CommandList>
    </Command>
  )
}

export default function CommandMenu({ open, onOpenChange, pages }: { open: boolean; onOpenChange: (open: boolean) => void; pages: PalettePage[] }) {
  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title={tr("搜索")} description={tr("搜索页面、内容和操作")} className="sm:max-w-xl">
      {/* Mounted per opening: the palette starts empty each time. */}
      {open && <Palette pages={pages} close={() => onOpenChange(false)} />}
    </CommandDialog>
  )
}
