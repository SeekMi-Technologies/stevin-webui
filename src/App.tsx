import { Fragment, Suspense, useEffect, useRef, useState } from "react"
import type React from "react"
import { ArrowBigUp, ArrowLeft, ArrowUpRight, BookOpen, ChevronDown, CircleArrowUp, CircleHelp, Command, Copy, Folder, Globe, History, Inbox, LayoutGrid, Lightbulb, Lock, LogOut, Mail, MessageSquare, Mic, Monitor, Moon, PanelLeft, Plug, Plus, Search, Settings, Sun, Users, Wrench, Zap } from "lucide-react"

import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarHeader, SidebarInset, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarRail, SidebarTrigger, useSidebar } from "@/components/ui/sidebar"
import { toast } from "@/lib/toast"

import { Toaster } from "@/components/ui/sonner"
import { ErrorBoundary } from "@/components/error-boundary"
import { TooltipProvider } from "@/components/ui/tooltip"
import { Button, buttonVariants } from "@/components/ui/button"
import { useTheme } from "@/components/theme-provider"
import { StevinWordmark } from "@/components/brand"
import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"
import { canonicalUrl, interceptLinks, navigate, pathOf, returnPath, routeOf, urlOf } from "@/lib/router"
import { byModel, daily, tasks } from "@/demo"
import { isLiveAuth } from "@/lib/auth-api"
import { planLabel, useUsage } from "@/lib/billing"
import { billingReturnRoute, readPendingBilling } from "@/lib/billing-return"
import { openSettings, settingsBackground, settingsRoute, settingsSection } from "@/lib/settings-route"
import { typingTarget } from "@/lib/shortcuts"
import { isPaletteShortcut } from "@/lib/command-search"
import { KbdGroup } from "@/components/ui/kbd"
import { AccessDeniedPage, ErrorPage, NotFoundPage, OfflinePage, OfflineBanner } from "@/pages/status"
import { SessionGate, useSession, warm } from "@/session"
import { integrationsListQuery, mcpsCatalogQuery, mcpsInstalledQuery, skillsListQuery } from "@/lib/customize-queries"
import { automationsListQuery, libraryListQuery, liveCallsQuery, liveConfigQuery } from "@/lib/page-queries"
import { demoSessionSummary } from "@/lib/sessions"
import { logout } from "@/lib/auth-api"
import { ROLE_LABEL } from "@/lib/domain-labels"
import { TOP_BAR_SLOT, topBarSlot } from "@/components/top-bar"
import { CUSTOMIZE_IDS, EXPLORE_LABEL } from "@/components/customize"
import { SidebarSessions } from "@/components/sidebar-sessions"
import { lang, setLang, tr, type Lang } from "@/i18n"

import { useHasDetailHead, ConversationSkeleton, DetailTabs, NewChatSkeleton } from "@/components/detail"
import { useNavigationGuard } from "@/components/draft-guard"
import { shouldHandleMuteKey } from "@/lib/live-call-media"
import { lazyPage, preloadPages } from "@/lib/lazy-page"
import { enterBackgroundPreload } from "@/lib/chunk-reload"
import { intent } from "@/components/page-table"


// Each page is a chunk of its own: the shell and the page in front are all a first load reads.
// Only high-frequency core pages opt into post-login idle warmup; heavier or infrequent pages
// load on hover/focus intent or actual navigation.
const LoginPage = lazyPage(() => import("@/pages/auth").then((m) => m.LoginPage))
const SettingsDialog = lazyPage(() => import("@/components/settings-dialog").then((m) => m.SettingsDialog))
const ActivityPage = lazyPage(() => import("@/pages/library-live").then((m) => m.LibraryActivityPage), { preload: "idle" })
const AuditLogPage = lazyPage(() => import("@/pages/audit-log").then((m) => m.AuditLogPage))
const AutomationsPage = lazyPage(() => import("@/pages/automations-live").then((m) => m.LiveAutomationsPage))
const IntegrationsPage = lazyPage(() => import("@/pages/integrations-live").then((m) => m.LiveIntegrationsPage))
const LibraryPage = lazyPage(() => import("@/pages/library-live").then((m) => m.LiveLibraryPage))
const LivePage = lazyPage(() => import("@/pages/live").then((m) => m.LivePage))
const McpsPage = lazyPage(() => import("@/pages/mcps-live").then((m) => m.LiveMcpsPage))
const NewChatPage = lazyPage(() => import("@/pages/new-chat").then((m) => m.NewChatPage), { preload: "idle" })
const PluginsListPage = lazyPage(() => import("@/pages/plugins-list").then((m) => m.PluginsListPage))
const PeoplePage = lazyPage(() => import("@/pages/people").then((m) => m.PeoplePage))
const PermissionsPage = lazyPage(() => import("@/pages/permissions").then((m) => m.PermissionsPage))
const SessionsPage = lazyPage(() => import("@/pages/sessions").then((m) => m.SessionsPage), { preload: "idle" })
const SkillsPage = lazyPage(() => import("@/pages/skills-live").then((m) => m.LiveSkillsPage))

// ⌘K's palette is a chunk of its own, read on the first open (or when the pointer reaches 搜索).
let commandMenuLoad: Promise<typeof import("@/components/command-menu")> | undefined
class SearchOffline extends Error {}
const loadCommandMenu = async () => {
  if (commandMenuLoad) return commandMenuLoad
  if (navigator.onLine === false) throw new SearchOffline()
  const leave = enterBackgroundPreload()
  commandMenuLoad = import("@/components/command-menu").finally(leave)
  return commandMenuLoad
}
const openSearch = () => window.dispatchEvent(new CustomEvent("hl:search"))
const MAC = /Mac|iPhone|iPad/.test(navigator.platform)
const NEW_KEYS = MAC ? ["⇧", "⌘", "O"] : ["Ctrl+Shift+O"]
const SEARCH_KEYS = MAC ? ["⌘", "K"] : ["Ctrl+K"]

// A sidebar shortcut shows while the pointer or focus is on its row.
function NavKeys({ keys }: { keys: string[] }) {
  return (
    <KbdGroup aria-hidden className="ml-auto gap-0.5 font-sans text-[11px] font-normal text-muted-foreground opacity-0 transition-opacity group-hover/menu-item:opacity-100 group-focus-within/menu-item:opacity-100 group-data-[collapsible=icon]:hidden">
      {keys.map((key) => key === "⇧" ? <ArrowBigUp key={key} className="size-2.5!" strokeWidth={2} />
        : key === "⌘" ? <Command key={key} className="size-2.5!" strokeWidth={2} />
        : <span key={key}>{key}</span>)}
    </KbdGroup>
  )
}

const TEAM_LABEL = tr("团队")
// Activity is a tab of the Library.
const LIBRARY_LABEL = tr("资料库")
const TEAM_TABS = [
  { id: "people", label: tr("成员"), icon: Users, page: PeoplePage },
  { id: "permissions", label: tr("权限"), icon: Lock, page: PermissionsPage },
  { id: "audit", label: tr("审计日志"), icon: History, page: AuditLogPage },
] as const

const NAV = [
  {
    id: "workspace", label: tr("工作区"), icon: LayoutGrid,
    items: [
      { id: "new", label: tr("新建|对话"), icon: Plus, page: NewChatPage },
      { id: "activity", label: tr("活动"), icon: Inbox, page: ActivityPage },
      { id: "live", label: tr("实时对话"), icon: Mic, page: LivePage },
      ...TEAM_TABS,
      { id: "sessions", label: tr("最近对话"), icon: MessageSquare, page: SessionsPage },
      { id: "automations", label: tr("自动化"), icon: Zap, page: AutomationsPage },
      { id: "library", label: tr("资料库"), icon: Folder, page: LibraryPage },
    ],
  },
  {
    // 技能, 插件 and MCP are one sidebar entry, 插件 (Plugins): one address,
    // /plugins, with the list in ?tab= and an open record in &details=.
    id: "configure", label: tr("配置"), icon: Settings,
    items: [
      { id: "integrations", label: tr("插件"), icon: Plug, page: IntegrationsPage },
      { id: "skills", label: tr("技能"), icon: Lightbulb, page: SkillsPage },
      { id: "mcps", label: tr("MCP|列表"), icon: Wrench, page: McpsPage },
    ],
  },
]
const ALL = [...NAV.flatMap((g) => g.items.map((i) => ({ ...i, group: g.label })))]
// The palette's pages: every page but 新建对话, which it lists as an action.
const PALETTE_PAGES = ALL.filter(({ id }) => id !== "new").map(({ id, label, icon }) => ({ id, label, icon }))
// The sidebar groups 插件 / 技能 / MCP under 插件 (Plugins) and 成员 / 权限 under 团队.
// The sidebar's icons: plain outlines, a little larger and lighter than the 16px ones elsewhere.
// Collapsed to icons, the 32px button keeps them centred.
const NAV_ICON = "[&_svg]:size-[18px] group-data-[collapsible=icon]:p-[7px]!"

type SidebarItem = { id: string; label: string; icon: typeof Plug; href?: string }
const SIDEBAR = NAV.flatMap((g) => g.items as SidebarItem[])
  .flatMap((item): SidebarItem[] => {
    if (item.id === "integrations") return [{ id: "customize", label: EXPLORE_LABEL, icon: Plug }]
    if (item.id === "people") return [{ id: "team", label: TEAM_LABEL, icon: Users }]
    if (CUSTOMIZE_IDS.includes(item.id) || item.id === "permissions" || item.id === "audit" || item.id === "sessions" || item.id === "activity") return []
    return [item]
  })

// The name a second-level page's breadcrumb ends with (undefined: no such entity, show the list).
const DETAIL_TITLE: Record<string, (id: string) => string | undefined> = {
  activity: (id) => tasks.find((task) => String(task.id) === id)?.title,
  automations: (id) => (id === "new" ? tr("新建自动化") : undefined),
  library: () => undefined,
  sessions: (id) => {
    let decoded = id
    try { decoded = decodeURIComponent(id) } catch { /* keep raw */ }
    return (!isLiveAuth ? demoSessionSummary(decoded)?.title : undefined) || (isLiveAuth ? tr("对话|页面") : undefined)
  },
  live: () => tr("实时对话"),
  integrations: () => undefined,
  mcps: () => undefined,
  skills: (id) => (id.includes("/") ? decodeURIComponent(id.split("/")[1]) : undefined),
}

// The status pages (404, no network, failed).
const STATUS = {
  notfound: { label: tr("找不到页面"), page: NotFoundPage },
  offline: { label: tr("网络已断开"), page: OfflinePage },
  error: { label: tr("出错了"), page: ErrorPage },
}

// Whether the browser has a network; the shell shows the offline page while it has none.
function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(navigator.onLine)
    window.addEventListener("online", on)
    window.addEventListener("offline", on)
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", on) }
  }, [])
  return online
}

function useShortcuts() {
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.shiftKey && (e.metaKey || e.ctrlKey) && !e.altKey && (e.key === "," || e.code === "Comma")) {
        e.preventDefault()
        openSettings()
        return
      }
      if (e.shiftKey && (e.metaKey || e.ctrlKey) && !e.altKey && (e.key.toLowerCase() === "o" || e.code === "KeyO")) {
        e.preventDefault()
        navigate("new")
        return
      }
      if (typingTarget(e.target)) return
      if (shouldHandleMuteKey(e)) window.dispatchEvent(new CustomEvent("hl:mute"))
    }
    window.addEventListener("keydown", on)
    return () => window.removeEventListener("keydown", on)
  }, [])
}

function usePathRoute() {
  const read = () => {
    const url = canonicalUrl(location.pathname, location.search, location.hash)
    if (url) history.replaceState(history.state, "", url)
    const route = routeOf(location.pathname, location.hash, location.search)
    const section = settingsSection(route)
    if (!section) return route
    const canonical = settingsRoute(section)
    if (route !== canonical) history.replaceState(history.state, "", urlOf(canonical, location.search))
    return canonical
  }
  const [route, setRoute] = useState(() => {
    const route = read()
    const back = billingReturnRoute(route, readPendingBilling())
    if (!back) return route
    history.replaceState(history.state, "", urlOf(back, location.search))
    return back
  })
  const current = useRef(route)
  const { dirty, request } = useNavigationGuard()
  useEffect(() => interceptLinks(), [])
  useEffect(() => {
    const key = "stevinRouteIndex"
    let position = Number(history.state?.[key] ?? 0)
    history.replaceState({ ...history.state, [key]: position }, "")
    let restoring: { delta: number } | null = null
    let approved = false
    const accept = (next: string, index: number) => { position = index; current.current = next; setRoute(next) }
    const on = () => {
      const next = read()
      const index = Number(history.state?.[key] ?? position + 1)
      history.replaceState({ ...history.state, [key]: index }, "")
      // Return to the current history entry before asking, retaining both Back and Forward.
      if (restoring) {
        const { delta } = restoring
        restoring = null
        request(() => { approved = true; history.go(delta) })
        return
      }
      if (approved) { approved = false; accept(next, index); return }
      if (next === current.current || !dirty.current) { accept(next, index); return }
      const delta = index - position
      if (delta) { restoring = { delta }; history.go(-delta); return }
      // A replaceState-driven navigation has no history step to undo.
      const target = location.pathname + location.search
      history.replaceState({ ...history.state, [key]: position }, "", pathOf(current.current))
      request(() => { history.replaceState({ ...history.state, [key]: index }, "", target); accept(next, index) })
    }
    window.addEventListener("popstate", on)
    return () => window.removeEventListener("popstate", on)
  }, [dirty, request])
  return route
}

// Compact row density using the app's standard text-sm / text-xs type scale.
const MENU_ROW = "h-7 gap-2 px-2 text-sm [&_svg:not([class*='size-'])]:size-4"

// What a page's list reads from core, asked for as soon as the pointer or the focus reaches its
// sidebar entry, so the list is usually there by the click.
const LISTS: Record<string, Parameters<typeof warm>[0][]> = isLiveAuth ? {
  live: [liveCallsQuery, liveConfigQuery],
  customize: [integrationsListQuery(lang), skillsListQuery(lang), mcpsInstalledQuery, mcpsCatalogQuery("curated"), mcpsCatalogQuery("custom")],
  automations: [automationsListQuery],
  library: [libraryListQuery],
} : {}
const PAGE_BY_ID = new Map(ALL.map((item) => [item.id, item.page]))
const warmPage = (id: string) => {
  void PAGE_BY_ID.get(id)?.preload()
}
const warmList = (id: string) => LISTS[id]?.forEach(warm)

// The rail as this person may see it: core's /api/me nav decides (same gates as its routes).
// Each grouped entry opens its first visible page and hides when none are visible.
function useSidebar_() {
  const { visible } = useSession()
  const firstCustomize = CUSTOMIZE_IDS.find(visible)
  const firstTeam = TEAM_TABS.find(({ id }) => visible(id))
  return SIDEBAR.flatMap((item) => {
    if (item.id === "customize") return firstCustomize ? [{ ...item, href: firstCustomize }] : []
    if (item.id === "team") return firstTeam ? [{ ...item, href: firstTeam.id }] : []
    return visible(item.id) ? [item] : []
  })
}

function TeamTabs({ value }: { value: string }) {
  const { visible } = useSession()
  const tabs = TEAM_TABS.filter(({ id }) => visible(id))
  if (tabs.length <= 1) return null
  return (
    <DetailTabs value={value} onValueChange={navigate} tabs={tabs} label={TEAM_LABEL} variant="plain" activationMode="manual" />
  )
}

// Sign out of this device: core ends the session and clears its cookie, then sign-in. If core
// never confirmed, the cookies are still valid, so stay put rather than pretend.
export async function signOut() {
  try { await logout() } catch { toast.error(tr("网络错误，请重试。")); return }
  window.location.assign("/login")
}

function AppSidebar({ route, activeSessionId }: { route: string; activeSessionId?: string }) {
  const { theme, setTheme } = useTheme()
  const sidebar = useSidebar_()
  const { me, live, ready } = useSession()
  const displayName = me.user.name || me.user.email || tr("账号")
  // The organisation is core's (/api/me); without a name, the workspace's own address.
  const orgName = me.org_name || window.location.hostname.split(".")[0]
  const role = ROLE_LABEL[me.user.role as keyof typeof ROLE_LABEL] ?? me.user.role
  const { open, isMobile, setOpenMobile, toggleSidebar } = useSidebar()
  // On a phone this button is inside the open drawer, so it only ever closes it.
  const toggleLabel = isMobile || open ? tr("收起侧栏") : tr("展开侧栏")
  // Live, the bar is core's period (GET /api/billing/usage); the demo keeps its sample month.
  const usage = useUsage()
  const used = byModel.reduce((n, model) => n + model.credits, 0)
  const quotaPercent = live ? Math.round(usage.data?.percent ?? 0) : Math.round((used / 10000) * 10) * 10
  const [now] = useState(() => Date.now())
  const daysRemaining = live
    ? Math.max(0, Math.ceil(((usage.data ? new Date(`${usage.data.period_end.slice(0, 10)}T00:00:00`).getTime() : now) - now) / 86_400_000))
    : Math.max(0, 31 - daily.length)
  const showQuota = !live || !!usage.data
  const planName = usage.data?.plan_name ?? me.plan_name
  const planKey = (planName ?? "").trim().toLowerCase()
  const showUpgradePlan = (!live || !!usage.data) && planKey !== "max"
  // The one search: opens the ⌘K palette. It sits right under 新建.
  const search = (
    <SidebarMenuItem>
      <SidebarMenuButton tooltip={tr("搜索")} onClick={() => { setOpenMobile(false); openSearch() }} {...intent(() => void loadCommandMenu().catch(() => {}))} className={`rounded-lg px-2.5 text-text-secondary ${NAV_ICON}`}>
        <Search strokeWidth={1.75} /><span>{tr("搜索")}</span><NavKeys keys={SEARCH_KEYS} />
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
  return (
    <Sidebar collapsible="icon">
      <nav aria-label={tr("主导航")} className="flex h-full min-h-0 w-full flex-col">
      {/* The collapse toggle first, then the wordmark. The toggle is a sidebar item
          like 搜索 below it (32 tall, the same icon, colour and column), and this row is the
          page's top bar's height (56), so the toggle, Stevin, the page's name and its button sit
          on one line, and the bar's hairline falls above 搜索. Collapsed, only the toggle is left. */}
      <SidebarHeader className="h-14 justify-center px-2 py-0">
        <SidebarMenu>
          <SidebarMenuItem className="flex min-w-0 items-center gap-1">
            <SidebarMenuButton tooltip={toggleLabel} aria-label={toggleLabel} onClick={toggleSidebar} className={`w-auto shrink-0 rounded-lg px-2.5 text-text-secondary ${NAV_ICON}`}>
              <PanelLeft strokeWidth={1.75} />
            </SidebarMenuButton>
            <a href="/" aria-label="Stevin" className="flex shrink-0 items-center text-foreground group-data-[collapsible=icon]:hidden">
              <StevinWordmark className="h-4 w-auto" />
            </a>
            {/* The organisation you're in, right after the mark (Stevin / the org's name from /api/me); it opens
                设置 → 工作区. Hidden with the mark when the sidebar folds. */}
            <span className="flex min-w-0 flex-1 items-center gap-1 group-data-[collapsible=icon]:hidden">
              <span className="ml-1 shrink-0 text-muted-foreground/60" aria-hidden="true">/</span>
              <Button variant="ghost" size="sm" onClick={() => openSettings("workspace")} // The whole button moves 3px down, so the name sits on the mark's baseline and
                // stays centred in its own hover box.
                className="h-6 min-w-0 shrink translate-y-[3px] justify-start px-1.5 text-sm font-medium text-text-secondary hover:text-foreground">
                <span className="truncate">{orgName}</span>
              </Button>
            </span>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent className="flex min-h-0 flex-col overflow-hidden">
        <ScrollArea
          type="auto"
          className="h-full min-h-0 flex-1 [&_[data-slot=scroll-area-viewport]>div]:block! [&_[data-slot=scroll-area-scrollbar]]:w-2 [&_[data-slot=scroll-area-scrollbar]]:p-[2px] [&_[data-slot=scroll-area-scrollbar]]:border-l-0 [&_[data-slot=scroll-area-thumb]]:bg-foreground/30 [&_[data-slot=scroll-area-thumb]:hover]:bg-foreground/45 [&_[data-slot=scroll-area-thumb]]:transition-colors group-data-[collapsible=icon]:[&_[data-slot=scroll-area-scrollbar]]:hidden"
        >
          <SidebarGroup className="px-2 pt-1">
            <SidebarGroupContent>
              <SidebarMenu className="gap-0.5">
                {ready && sidebar[0]?.id !== "new" && search}
                {ready ? sidebar.map((i) => {
                  const active = i.id === "customize" ? CUSTOMIZE_IDS.includes(route)
                    : i.id === "team" ? TEAM_TABS.some(({ id }) => id === route)
                    : i.id === "library" ? route === "library" || route === "activity"
                    : route === i.id
                  return (
                    <Fragment key={i.id}>
                    <SidebarMenuItem>
                      <SidebarMenuButton asChild isActive={active} tooltip={i.label} className={`rounded-lg px-2.5 text-text-secondary data-active:text-foreground ${NAV_ICON}`}>
                        <a href={pathOf(i.href ?? i.id)} {...intent(() => { warmPage(i.href ?? i.id); warmList(i.id) })}><i.icon strokeWidth={1.75} /><span>{i.label}</span>{i.id === "new" && <NavKeys keys={NEW_KEYS} />}</a>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                    {i.id === "new" && search}
                    </Fragment>
                  )
                }) : Array.from({ length: 6 }, (_, i) => i === 1 ? <Fragment key={i}>{search}</Fragment> : (
                  <SidebarMenuItem key={i}>
                    <div className="flex h-8 items-center gap-2.5 px-2.5 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
                      <Skeleton className="size-4 shrink-0 rounded-md" />
                      <Skeleton className={cn("h-3.5 group-data-[collapsible=icon]:hidden", i % 2 === 0 ? "w-20" : "w-24")} />
                    </div>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
          {ready ? (
            <SidebarSessions route={route} activeSessionId={activeSessionId} navIconClass={NAV_ICON} />
          ) : (
            <div className="mt-2 flex flex-col gap-1 px-2 group-data-[collapsible=icon]:hidden">
              <Skeleton className="mx-2.5 mb-1 h-3 w-16" />
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="flex h-8 items-center px-2.5">
                  <Skeleton className={i === 0 ? "h-3.5 w-36" : i === 1 ? "h-3.5 w-28" : i === 2 ? "h-3.5 w-40" : "h-3.5 w-32"} />
                </div>
              ))}
            </div>
          )}
        </ScrollArea>
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border p-2 group-data-[collapsible=icon]:border-t-0">
        {!ready ? (
          <div className="flex h-9 items-center gap-2 px-2 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
            <Skeleton className="size-6 shrink-0 rounded-full group-data-[collapsible=icon]:size-7" />
            <Skeleton className="h-3.5 w-24 group-data-[collapsible=icon]:hidden" />
          </div>
        ) : (
        <SidebarMenu>
          {/* Single-line footer: compact avatar, name · plan ⌄ on the left, settings
              gear pinned to the right. Collapsed, settings sits above the avatar. */}
          <SidebarMenuItem className="flex items-center gap-1 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:items-start group-data-[collapsible=icon]:gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size="default" tooltip={tr("账号")} className="h-9 w-auto min-w-0 flex-1 gap-2 rounded-lg px-2 data-[state=open]:bg-sidebar-accent group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:flex-none group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:rounded-full group-data-[collapsible=icon]:p-0!">
                  <Avatar aria-hidden="true" className="size-6 shrink-0 group-data-[collapsible=icon]:size-7"><AvatarFallback className="text-[11px] font-medium">{displayName.slice(0, 1).toUpperCase()}</AvatarFallback></Avatar>
                  <span className="flex min-w-0 flex-1 items-center gap-1 group-data-[collapsible=icon]:hidden">
                    {/* The plan wraps out of sight when both don't fit, so the name keeps the room. */}
                    <span className="flex h-5 min-w-0 flex-wrap items-center gap-x-1 overflow-hidden">
                      <span className="max-w-full truncate text-sm leading-5 font-medium text-foreground">{displayName}</span>
                      {planName && (
                        <span className="shrink-0 whitespace-nowrap text-xs leading-5 text-muted-foreground">
                          <span aria-hidden="true" className="mr-1">·</span>{planLabel(planName)}
                        </span>
                      )}
                    </span>
                    <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
                  </span>
                  <span className="sr-only">{tr("账号")}</span>
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" className="w-56">
                <DropdownMenuLabel className="flex min-w-0 items-center px-2 py-1.5 font-normal">
                  {me.user.email && <span className="min-w-0 truncate text-sm font-medium text-foreground" title={me.user.email}>{me.user.email}</span>}
                  {role && (
                    <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">
                      {me.user.email && <span aria-hidden="true" className="mx-1">·</span>}
                      {role}
                    </span>
                  )}
                </DropdownMenuLabel>
                <DropdownMenuSeparator className="my-1" />
                {showQuota && <><DropdownMenuItem onSelect={() => openSettings("billing")} className="flex-col items-stretch gap-1.5 px-2 py-1.5 text-xs">
                  <span className="flex w-full items-center justify-between gap-2 tabular-nums">
                    <span className="text-foreground">{tr("本月额度")}</span>
                    <span className="shrink-0 text-muted-foreground">
                      <span className="font-medium text-foreground">{quotaPercent}%</span>
                      <span aria-hidden="true" className="mx-1">·</span>
                      <span>{tr("{0} 天后重置", [daysRemaining])}</span>
                    </span>
                  </span>
                  <Progress aria-label={tr("本月额度 {0}%", [quotaPercent])} value={Math.min(100, quotaPercent)} className="h-1 w-full [&_[data-slot=progress-indicator]]:bg-info-border" />
                </DropdownMenuItem>
                <DropdownMenuSeparator className="my-1" /></>}
                <DropdownMenuItem onSelect={() => openSettings()} className={MENU_ROW}><Settings /><span>{tr("设置")}</span><DropdownMenuShortcut>⇧⌘,</DropdownMenuShortcut></DropdownMenuItem>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger className={MENU_ROW}><Sun />{tr("外观")}</DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuRadioGroup value={theme} onValueChange={(v) => setTheme(v as typeof theme)}>
                      <DropdownMenuRadioItem value="light" className="h-7 text-sm"><Sun />{tr("浅色")}</DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value="dark" className="h-7 text-sm"><Moon />{tr("深色")}</DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value="system" className="h-7 text-sm"><Monitor />{tr("跟随系统")}</DropdownMenuRadioItem>
                    </DropdownMenuRadioGroup>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger className={MENU_ROW}><Globe />{tr("语言")}</DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuRadioGroup value={lang} onValueChange={(v) => setLang(v as Lang)}>
                      <DropdownMenuRadioItem value="zh" className="h-7 text-sm">中文</DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value="en" className="h-7 text-sm">English</DropdownMenuRadioItem>
                    </DropdownMenuRadioGroup>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger className={MENU_ROW}><CircleHelp />{tr("获取帮助")}</DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="w-60">
                    <DropdownMenuItem
                      className={MENU_ROW}
                      onSelect={() => {
                        void (async () => {
                          try {
                            await navigator.clipboard.writeText("support@stevinhq.com")
                            toast.success(tr("已复制"))
                          } catch {
                            toast.error(tr("复制失败，请重试"))
                          }
                        })()
                      }}
                    >
                      <Mail />
                      <span className="flex-1 truncate">support@stevinhq.com</span>
                      <Copy className="size-3.5 text-muted-foreground" />
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild className={MENU_ROW}>
                      <a href="https://manual.stevinhq.com/" target="_blank" rel="noopener noreferrer">
                        <BookOpen />
                        <span className="flex-1">{tr("使用文档")}</span>
                        <ArrowUpRight className="size-3.5 text-muted-foreground" />
                      </a>
                    </DropdownMenuItem>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                {showUpgradePlan && <>
                  <DropdownMenuSeparator className="my-1" />
                  <DropdownMenuItem onSelect={() => openSettings("plan")} className={MENU_ROW}><CircleArrowUp />{tr("升级套餐")}</DropdownMenuItem>
                </>}
                <DropdownMenuSeparator className="my-1" />
                <DropdownMenuItem variant="destructive" onSelect={() => void signOut()} className={MENU_ROW}><LogOut />{tr("退出登录")}</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <SidebarMenuButton tooltip={tr("设置")} aria-label={tr("设置")} onClick={() => openSettings()} className={`w-auto shrink-0 rounded-lg px-2.5 text-text-secondary group-data-[collapsible=icon]:order-first ${NAV_ICON}`}><Settings strokeWidth={1.75} /></SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        )}
      </SidebarFooter>
      <SidebarRail />
      </nav>
    </Sidebar>
  )
}

// Keep the server-provided navigation gate in place before mounting a protected page.
function PageGate({ id, label, fallback, children }: { id: string; label: string; fallback?: React.ReactNode; children: React.ReactNode }) {
  const { ready, visible, can } = useSession()
  const allowed = visible(id)
  const activityHome = ready && id === "new" && !allowed && visible("activity")
  useEffect(() => {
    if (activityHome) navigate("activity", { replace: true })
  }, [activityHome])
  if (!ready) return <>{fallback ?? null}</>
  if (activityHome) return null
  return allowed ? children : <AccessDeniedPage page={label} canReadPeople={can("people:read")} />
}

// /plugins with no tab: the first of 插件 / 技能 / MCP this person can reach, as the sidebar
// entry opens. With none, 插件's own no-access page answers.
function CustomizeRedirect() {
  const { ready, visible } = useSession()
  const first = CUSTOMIZE_IDS.find(visible) ?? CUSTOMIZE_IDS[0]
  useEffect(() => {
    if (ready) navigate(first, { replace: true, search: location.search })
  }, [ready, first])
  return null
}

function PreloadPages() {
  const { ready } = useSession()
  useEffect(() => {
    if (ready) preloadPages()
  }, [ready])
  return null
}

export default function App() {
  const pathRoute = usePathRoute()
  const section = settingsSection(pathRoute)
  // Loaded on first open, then kept mounted: the demo's saved settings live in it.
  const [settingsOpened, setSettingsOpened] = useState(false)
  if (section && !settingsOpened) setSettingsOpened(true)
  const route = section ? settingsBackground() : pathRoute
  // The page scrolls in the ScrollArea's viewport, not the window: watch it for the top bar's
  // hairline, and take it back to the top on every new page.
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null)
  // Kept with the route it was measured on, so a new page starts with no line without a reset.
  const [scrolledOn, setScrolledOn] = useState<string | null>(null)
  const scrolled = scrolledOn === route
  // (Re-attached on every route and whenever the shell mounts: sign-in and the session check have
  // no shell, so the viewport comes and goes.)
  useEffect(() => {
    const vp = scroller?.querySelector<HTMLElement>("[data-slot=scroll-area-viewport]")
    if (!vp) return
    vp.scrollTo(0, 0)
    const on = () => setScrolledOn(vp.scrollTop > 0 ? route : null)
    vp.addEventListener("scroll", on, { passive: true })
    return () => vp.removeEventListener("scroll", on)
  }, [route, scroller])
  useShortcuts()
  // The palette: ⌘K / Ctrl+K toggles it, the sidebar's 搜索 opens it. Its chunk loads on the
  // first open and stays mounted after, so closing animates and reopening is instant.
  const [cmdOpen, setCmdOpen] = useState(false)
  const [CommandMenu, setCommandMenu] = useState<typeof import("@/components/command-menu").default>()
  useEffect(() => {
    if (!cmdOpen || CommandMenu) return
    let cancelled = false
    void loadCommandMenu().then(({ default: Menu }) => {
      if (!cancelled) setCommandMenu(() => Menu)
    }, (error: unknown) => {
      if (cancelled) return
      setCmdOpen(false)
      toast.error(tr("搜索失败"), { link: error instanceof SearchOffline
        ? { label: tr("重试"), onClick: openSearch }
        : { label: tr("重新加载"), onClick: () => window.location.reload() } })
    })
    return () => { cancelled = true }
  }, [cmdOpen, CommandMenu])
  const cmdIsOpen = useRef(false)
  useEffect(() => { cmdIsOpen.current = cmdOpen }, [cmdOpen])
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!isPaletteShortcut(e, typingTarget(e.target), cmdIsOpen.current)) return
      e.preventDefault()
      setCmdOpen(!cmdIsOpen.current)
    }
    const search = () => setCmdOpen(true)
    window.addEventListener("keydown", on)
    window.addEventListener("hl:search", search)
    return () => { window.removeEventListener("keydown", on); window.removeEventListener("hl:search", search) }
  }, [])
  const hasDetailHead = useHasDetailHead()
  // A second-level page is the list's route plus an id (#automations/41): the same page
  // component draws it, so the list's state survives the round trip.
  const online = useOnline()
  const [, redraw] = useState(0)
  useEffect(() => {
    const on = () => redraw((n) => n + 1)
    window.addEventListener("hl:saved", on)
    return () => window.removeEventListener("hl:saved", on)
  }, [])
  // A page's record may be more than one segment (a skill is /skills/<publisher>/<name>).
  const [base, ...rest] = route.split("/")
  const sub = rest.join("/") || undefined
  const teamTab = TEAM_TABS.find(({ id }) => id === base)
  useEffect(() => {
    let label: string
    if (section) label = tr("设置")
    else if (base === "login") label = tr("登录")
    else if (base === "plugins") label = EXPLORE_LABEL
    else if (base === "offline") label = STATUS.offline.label
    else if (base === "error") label = STATUS.error.label
    else if (base === "new") label = tr("新建对话")
    else {
      const page = ALL.find((item) => item.id === base)
      label = !page ? STATUS.notfound.label
        : teamTab ? TEAM_LABEL
        : base === "activity" ? LIBRARY_LABEL
        : !sub && CUSTOMIZE_IDS.includes(base) ? EXPLORE_LABEL : page.label
    }
    document.title = `${label} - Stevin`
  }, [base, sub, online, section, teamTab])
  // Sign in stands alone, outside the shell.
  if (base === "login") return <><Suspense fallback={null}><LoginPage /></Suspense><Toaster position="bottom-right" /></>
  // An address that is no page, no network, a page that failed (#offline, #error show the
  // last two on demand): one of the status pages in the shell, under its own title.
  const found = ALL.find((p) => p.id === (base === "plugins" ? CUSTOMIZE_IDS[0] : base))
  const status = base === "offline" ? STATUS.offline : base === "error" ? STATUS.error : found ? undefined : STATUS.notfound
  const cur = found ?? { ...ALL[0], id: base, label: status!.label, page: status!.page }
  const Page = cur.page as React.ComponentType<{ sub?: string }>
  // The page reads its own record (and says when it is missing), so any id on a page that has
  // records passes through under the page's name. The demo's activity knows its tasks' titles.
  const own = isLiveAuth || !["activity", "sessions", "live"].includes(cur.id)
  // A new skill is written in a dialog over the list, so the list keeps its own bar.
  const newSkill = cur.id === "skills" && sub === "new"
  const detail = sub && !newSkill ? DETAIL_TITLE[cur.id]?.(sub) ?? (own && cur.id in DETAIL_TITLE ? cur.label : undefined) : undefined
  const isSessionDetail = (cur.id === "sessions" || cur.id === "live") && !!detail
  const isLiveFullHeight = cur.id === "live" && isLiveAuth && !detail
  const isNewChat = cur.id === "new" && !status
  return (
    <SessionGate>
    {base === "plugins" && <CustomizeRedirect />}
    <PreloadPages />
    <TooltipProvider>
      <SidebarProvider defaultOpen={window.innerWidth >= 1024} style={{ "--sidebar-width": "15rem" } as React.CSSProperties}>
        <a
          href="#main"
          onClick={(e) => {
            e.preventDefault()
            document.getElementById("main")?.focus()
          }}
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "fixed top-2.5 left-2 z-50 min-w-[8rem] bg-background shadow-md -translate-y-[calc(100%+1rem)] focus-visible:translate-y-0 transition-none",
          )}
        >
          {tr("跳到主内容")}
        </a>
        <AppSidebar route={cur.id} activeSessionId={cur.id === "sessions" ? sub : undefined} />
        {/* The page is a panel on the sidebar's ground (shadcn's inset sidebar). */}
        {/* The page beside the sidebar, no box around it. It scrolls in shadcn's ScrollArea (a
            thin bar that floats over the page, shown while you scroll). The top bar has no line
            until the page scrolls under it; then it stays at the top with a hairline. */}
        <SidebarInset id="main" tabIndex={-1} className="h-svh overflow-hidden outline-none">
          {isNewChat ? (
            <ScrollArea type="scroll" className="h-full [&_[data-slot=scroll-area-viewport]>div]:block! [&>[data-slot=scroll-area-scrollbar]]:z-20">
              <header className="sticky top-0 z-10 bg-background/95 backdrop-blur md:hidden">
                <div className="flex h-14 w-full items-center gap-2 px-6">
                  <SidebarTrigger aria-label={tr("展开侧栏")} className="-ml-2 text-muted-foreground [&_svg]:size-[18px]! [&_svg]:stroke-[1.75]" />
                </div>
              </header>
              <div className="flex min-h-full flex-col">
                {!online && <div className="mx-auto w-full max-w-[640px] px-6 pt-3"><OfflineBanner /></div>}
                <PageGate id={cur.id} label={cur.label} fallback={<NewChatSkeleton />}><ErrorBoundary at={route}><Suspense fallback={<NewChatSkeleton />}><Page key={cur.id} /></Suspense></ErrorBoundary></PageGate>
              </div>
            </ScrollArea>
          ) : isSessionDetail || isLiveFullHeight ? (
            <div className="flex h-full min-h-0 flex-col">
              <header className={cn("shrink-0 border-b bg-background/95 backdrop-blur", isSessionDetail ? "border-border" : "border-transparent")}>
                <div className={cn("flex h-14 w-full items-center gap-2 px-6", !isSessionDetail && "mx-auto max-w-[970px]")}>
                  <SidebarTrigger aria-label={tr("展开侧栏")} className="-ml-2 text-muted-foreground md:hidden [&_svg]:size-[18px]! [&_svg]:stroke-[1.75]" />
                  {isSessionDetail && history.state?.fromLibrary && (
                    <a href={returnPath("/library")} aria-label={tr("资料库")} className="-ml-1 rounded-lg p-1 hover:bg-muted">
                      <ArrowLeft className="size-5" />
                    </a>
                  )}
                  {isSessionDetail ? (
                    <h1 className="sr-only">{detail}</h1>
                  ) : (
                    <h1 className="shrink-0 text-xl font-semibold">{cur.label}</h1>
                  )}
                  <div ref={topBarSlot("title")} id={TOP_BAR_SLOT.title} className="flex min-w-0 items-center gap-2 empty:hidden" />
                  <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-2">
                    <div ref={topBarSlot("actions")} id={TOP_BAR_SLOT.actions} className="contents" />
                  </div>
                </div>
              </header>
              <div className="flex min-h-0 flex-1 flex-col">
                {!online && !status && <div className="mx-auto w-full max-w-[740px] px-6 pt-3"><OfflineBanner /></div>}
                {status ? <status.page /> : (
                  <PageGate id={cur.id} label={cur.label} fallback={<div className="mx-auto w-full max-w-[740px] px-6 py-8"><ConversationSkeleton /></div>}><ErrorBoundary at={route}><Suspense fallback={<div className="mx-auto w-full max-w-[740px] px-6 py-8"><ConversationSkeleton /></div>}><Page key={cur.id} sub={isSessionDetail ? sub : undefined} /></Suspense></ErrorBoundary></PageGate>
                )}
              </div>
            </div>
          ) : (
            <ScrollArea ref={setScroller} type="scroll" className="h-full [&_[data-slot=scroll-area-viewport]>div]:block! [&>[data-slot=scroll-area-scrollbar]]:z-20">
              <header className={cn("sticky top-0 z-10 bg-background/95 backdrop-blur transition-[border-color] border-b",
                scrolled ? "border-border" : "border-transparent")}>
                <div className="mx-auto flex h-14 w-full max-w-[970px] items-center gap-2 px-6">
                  {/* On a phone the sidebar is a drawer: this opens it. */}
                  <SidebarTrigger aria-label={tr("展开侧栏")} className="-ml-2 text-muted-foreground md:hidden [&_svg]:size-[18px]! [&_svg]:stroke-[1.75]" />
                  {detail && cur.id !== "activity" ? (
                    // A second-level page: ← and the list it belongs to as a breadcrumb for
                    // plugin and connector pages. The record's name is the h1, in the page's own
                    // head right under it; until that head is drawn the bar holds a hidden one.
                    <>
                      <nav aria-label={tr("面包屑")} className="flex min-w-0">
                        <a href={returnPath(CUSTOMIZE_IDS.includes(cur.id) ? "/plugins" : pathOf(cur.id))} className="group/back -ml-1.5 flex h-9 min-w-0 items-center gap-2 rounded-lg px-1.5 text-xl hover:bg-foreground/[0.08]">
                          <ArrowLeft className="size-5 shrink-0 transition-transform group-hover/back:-translate-x-0.5" />
                          <span className="truncate">{cur.label}</span>
                        </a>
                      </nav>
                      {!hasDetailHead && <h1 className="sr-only">{detail}</h1>}
                    </>
                  ) : (
                    <h1 className="shrink-0 text-xl font-semibold">{teamTab ? TEAM_LABEL : CUSTOMIZE_IDS.includes(cur.id) ? EXPLORE_LABEL : cur.id === "activity" ? LIBRARY_LABEL : cur.label}</h1>
                  )}
                  <div ref={topBarSlot("title")} id={TOP_BAR_SLOT.title} className="flex items-center gap-2 empty:hidden" />
                  <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-2">
                    <div ref={topBarSlot("actions")} id={TOP_BAR_SLOT.actions} className="contents" />
                  </div>
                </div>
              </header>
              {/* Radix wraps the content in a display:table div that grows to fit anything wide; as a
                  block, a wide table scrolls in its own box and the page never scrolls sideways. The
                  scrollbar sits above the sticky top bar (z-20 over its z-10), so the bar never covers it. */}
              {/* 3 below the bar's line: the first row of every page (its segments, the head's tile, a card)
                  starts level with the sidebar's 搜索. */}
              <div className="mx-auto flex w-full max-w-[970px] flex-col px-6 pt-[3px] pb-18">
                {!online && !status && <OfflineBanner />}
                {status ? <status.page /> : (
                  <PageGate id={cur.id} label={cur.label} fallback={null}>
                    {!detail && teamTab && <TeamTabs value={cur.id} />}
                    <ErrorBoundary at={route}>
                      <Suspense fallback={null}>
                        {!detail && CUSTOMIZE_IDS.includes(cur.id)
                          ? <PluginsListPage creating={newSkill} />
                          : <Page key={cur.id} sub={detail ? sub : undefined} />}
                      </Suspense>
                    </ErrorBoundary>
                  </PageGate>
                )}
              </div>
            </ScrollArea>
          )}
        </SidebarInset>
      </SidebarProvider>
      {settingsOpened && <Suspense fallback={null}><SettingsDialog section={section} /></Suspense>}
      {CommandMenu && <CommandMenu open={cmdOpen} onOpenChange={setCmdOpen} pages={PALETTE_PAGES} />}
      <Toaster position="bottom-right" />
    </TooltipProvider>
    </SessionGate>
  )
}
