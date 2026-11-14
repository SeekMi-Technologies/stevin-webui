import { permissionGroups } from "@/permissions-data"
import { useEffect, useRef, useState } from "react"
import type React from "react"
import { Activity, ArrowLeft, SlidersHorizontal, AudioLines, Building2, ChevronDown, FileQuestion, Languages, LayoutGrid, Library, Lightbulb, Lock, LogIn, LogOut, Monitor, Moon, PanelLeft, Plug, Plus, Search, Settings, Sparkles, Sun, TriangleAlert, User, UserPlus, Users, WifiOff, Wrench, Zap } from "lucide-react"

import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarHeader, SidebarInset, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarRail, SidebarTrigger, useSidebar } from "@/components/ui/sidebar"
import { Toaster } from "@/components/ui/sonner"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { Button } from "@/components/ui/button"
import { useTheme } from "@/components/theme-provider"
import { StevinWordmark } from "@/components/brand"
import { useCommandState } from "cmdk"
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator, CommandShortcut } from "@/components/ui/command"
import { Kbd } from "@/components/ui/kbd"
import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"
import { canonicalUrl, interceptLinks, navigate, pathOf, routeOf } from "@/lib/router"
import { isLiveAuth } from "@/lib/auth-api"
import { useUsage } from "@/lib/billing"
import { automations, byModel, daily, ruleText, integrations, library, mcpCatalog, mcpInstalled, people, skills, tasks } from "@/data"
import { openSettings, SettingsDialog } from "@/components/settings-dialog"
import { LoginPage } from "@/pages/auth"
import { marketingUrl } from "@/lib/marketing"
import { ErrorPage, NotFoundPage, OfflinePage } from "@/pages/status"
import { useDemo } from "@/demo"
import { SessionGate, useSession } from "@/session"
import { logout } from "@/lib/auth-api"
import { ROLE_LABEL } from "@/data"
import { TOP_BAR_SLOT, topBarSlot } from "@/components/top-bar"
import { CUSTOMIZE_IDS } from "@/components/customize"
import { ActivityPage } from "@/pages/activity"
import { AutomationsPage } from "@/pages/automations"
import { IntegrationsPage } from "@/pages/integrations"
import { LibraryPage } from "@/pages/library"
import { LivePage } from "@/pages/live"
import { McpsPage } from "@/pages/mcps"
import { PeoplePage } from "@/pages/people"
import { PermissionsPage } from "@/pages/permissions"
import { SkillsPage } from "@/pages/skills"
import { lang, setLang, tr, type Lang } from "@/i18n"

import { useNavigationGuard } from "@/components/draft-guard"

const SHOW_DEMOS = import.meta.env.DEV || import.meta.env.VITE_SHOW_DEMOS === "true"

const NAV = [
  {
    id: "workspace", label: tr("工作区"), icon: LayoutGrid,
    items: [
      { id: "activity", label: tr("活动"), icon: Activity, page: ActivityPage },
      { id: "live", label: tr("实时对话"), icon: AudioLines, page: LivePage },
      { id: "automations", label: tr("自动化"), icon: Zap, page: AutomationsPage },
      { id: "library", label: tr("资料库"), icon: Library, page: LibraryPage },
    ],
  },
  {
    // 技能, 集成 and MCP are one sidebar entry, 自定义 (as Claude's Customize): each keeps its
    // own address (#skills, #integrations, #mcps), and the page switches between them.
    id: "configure", label: tr("配置"), icon: Settings,
    items: [
      { id: "integrations", label: tr("集成"), icon: Plug, page: IntegrationsPage },
      { id: "skills", label: tr("技能"), icon: Lightbulb, page: SkillsPage },
      { id: "mcps", label: tr("MCP|列表"), icon: Wrench, page: McpsPage },
    ],
  },
  {
    id: "org", label: tr("组织"), icon: Building2,
    items: [
      { id: "people", label: tr("成员"), icon: Users, page: PeoplePage },
      { id: "permissions", label: tr("权限"), icon: Lock, page: PermissionsPage },
    ],
  },
]
const ALL = [...NAV.flatMap((g) => g.items.map((i) => ({ ...i, group: g.label })))]
// The sidebar: every page, but 集成 / 技能 / MCP as the one 自定义 entry (opening 集成).
type SidebarItem = { id: string; label: string; icon: typeof Plug; href?: string }
const SIDEBAR = NAV.flatMap((g) => g.items as SidebarItem[])
  .flatMap((i): SidebarItem[] => (i.id === "integrations" ? [{ id: "customize", label: tr("自定义|页面"), icon: SlidersHorizontal, href: "integrations" }] : CUSTOMIZE_IDS.includes(i.id) ? [] : [i]))

// The name a second-level page's breadcrumb ends with (undefined: no such entity, show the list).
const DETAIL_TITLE: Record<string, (id: string) => string | undefined> = {
  activity: (id) => tasks.find((task) => String(task.id) === id)?.title,
  automations: (id) => (id === "new" ? tr("新建自动化") : automations.find((a) => String(a.id) === id)?.name),
  library: (id) => library.find((l) => String(l.id) === id)?.name,
  integrations: (id) => integrations.find((i) => i.id === id)?.name,
  mcps: (id) => [...mcpInstalled, ...mcpCatalog].find((m) => m.id === id)?.name,
  skills: (id) => (id === "new" ? tr("新建技能") : skills.find((k) => k.id === id)?.name ?? (id.includes("/") ? decodeURIComponent(id.split("/")[1]) : undefined)),
}

// The status pages (404, no network, failed) and how the demo reaches them.
const STATUS = {
  notfound: { label: tr("找不到页面"), page: NotFoundPage },
  offline: { label: tr("网络已断开"), page: OfflinePage },
  error: { label: tr("出错了"), page: ErrorPage },
}
const DEMO_PAGES = [
  { href: "/login", label: tr("登录页"), icon: LogIn },
  { href: marketingUrl("/get-started"), label: tr("创建新工作区"), icon: UserPlus },
  { href: "/nowhere", label: tr("404 页面"), icon: FileQuestion },
  { href: "/offline", label: tr("断网"), icon: WifiOff },
  { href: "/error", label: tr("加载出错"), icon: TriangleAlert },
]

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
      const t = e.target as HTMLElement
      if (e.metaKey || e.ctrlKey || e.altKey || t.closest("input, textarea, select, [contenteditable]")) return
      if (e.key === "/") { e.preventDefault(); window.dispatchEvent(new CustomEvent("hl:search")) }
      else if (e.key === "n" || e.key === "N") window.dispatchEvent(new CustomEvent("hl:new-task"))
      else if (e.key === "m" || e.key === "M") window.dispatchEvent(new CustomEvent("hl:mute"))
    }
    window.addEventListener("keydown", on)
    return () => window.removeEventListener("keydown", on)
  }, [])
}

function usePathRoute() {
  const read = () => routeOf(location.pathname, location.hash)
  const [route, setRoute] = useState(() => {
    // An old hash address (#people, /automations#/41) is rewritten to its path once.
    const canonical = canonicalUrl(location.pathname, location.search, location.hash)
    if (canonical) history.replaceState(history.state, "", canonical)
    return read()
  })
  const current = useRef(route)
  const guard = useNavigationGuard()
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
        guard.request(() => { approved = true; history.go(delta) })
        return
      }
      if (approved) { approved = false; accept(next, index); return }
      if (next === current.current || !guard.dirty.current) { accept(next, index); return }
      const delta = index - position
      if (delta) { restoring = { delta }; history.go(-delta); return }
      // A replaceState-driven navigation has no history step to undo.
      const target = location.pathname + location.search
      history.replaceState({ ...history.state, [key]: position }, "", pathOf(current.current))
      guard.request(() => { history.replaceState({ ...history.state, [key]: index }, "", target); accept(next, index) })
    }
    window.addEventListener("popstate", on)
    return () => window.removeEventListener("popstate", on)
  }, [guard.dirty, guard.request])
  return route
}

// What the one search finds besides pages: every task, automation, file, integration, MCP
// server, skill, member and permission, each opening its own page (or its list's, when it has
// none). Listed only once something is typed, so the empty palette stays short.
const CONTENT = [
  { heading: tr("任务"), items: tasks.map((t) => ({ key: `t${t.id}`, label: t.title, hint: `#${t.id}`, href: "activity", icon: Activity })) },
  { heading: tr("自动化"), items: automations.map((a) => ({ key: `a${a.id}`, label: a.name, hint: ruleText(a), href: `automations/${a.id}`, icon: Zap })) },
  { heading: tr("资料库"), items: library.map((l) => ({ key: `l${l.id}`, label: l.name, hint: l.owner, href: `library/${l.id}`, icon: Library })) },
  { heading: tr("集成"), items: integrations.map((i) => ({ key: `i${i.id}`, label: i.name, hint: i.desc, href: `integrations/${i.id}`, icon: Plug })) },
  { heading: "MCP", items: [...mcpInstalled, ...mcpCatalog].map((m) => ({ key: `m${m.id}`, label: m.name, hint: m.desc, href: `mcps/${m.id}`, icon: Wrench })) },
  { heading: tr("技能"), items: skills.map((k) => ({ key: `k${k.id}`, label: k.name, hint: k.what, href: `skills/${k.id}`, icon: Lightbulb })) },
  { heading: tr("成员"), items: people.map((p) => ({ key: `p${p.email}`, label: p.name, hint: p.email, href: "people", icon: User })) },
  { heading: tr("权限"), items: permissionGroups.flatMap((g) => g.rows).map((r) => ({ key: `r${r.id}`, label: r.label, hint: r.id, href: "permissions", icon: Lock })) },
]

function ContentGroups({ run }: { run: (fn: () => void) => void }) {
  const search = useCommandState((s) => s.search)
  const { live } = useSession()
  // Demo records only: a signed-in console searches its own data once pages read core.
  if (!search || live) return null
  return CONTENT.map((g) => (
    <CommandGroup key={g.heading} heading={g.heading}>
      {g.items.map((i) => (
        <CommandItem key={i.key} value={`${i.label} ${i.hint} ${i.key}`} onSelect={() => run(() => { navigate(i.href) })}>
          <i.icon /><span className="truncate">{i.label}</span><span className="ml-auto max-w-[45%] truncate text-xs text-muted-foreground">{i.hint}</span>
        </CommandItem>
      ))}
    </CommandGroup>
  ))
}

// ⌘K (or /): the console's one search. Jump to any page or any thing on one, start something
// new, or switch the theme, from anywhere.
function CommandMenu({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { setTheme } = useTheme()
  const { fresh, setFresh } = useDemo()
  const { visible } = useSession()
  const run = (fn: () => void) => { onOpenChange(false); fn() }
  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title={tr("搜索")} description={tr("搜索页面、内容和操作")}>
      <Command>
      <CommandInput placeholder={tr("搜索任务、文件、集成、成员…")} />
      <CommandList>
        <CommandEmpty>{tr("没有找到。")}</CommandEmpty>
        <CommandGroup heading={tr("页面")}>
          {ALL.filter((i) => visible(i.id)).map((i) => (
            <CommandItem key={i.id} value={`${i.label} ${i.id}`} onSelect={() => run(() => { navigate(i.id) })}>
              <i.icon />{i.label}
            </CommandItem>
          ))}
        </CommandGroup>
        <ContentGroups run={run} />
        <CommandSeparator />
        <CommandGroup heading={tr("操作")}>
          <CommandItem onSelect={() => run(() => { navigate("activity"); setTimeout(() => window.dispatchEvent(new CustomEvent("hl:new-task")), 50) })}><Plus />{tr("新建任务")}<CommandShortcut>N</CommandShortcut></CommandItem>
          <CommandItem onSelect={() => run(() => { navigate("automations/new") })}><Zap />{tr("新建自动化")}</CommandItem>
          <CommandItem onSelect={() => run(() => openSettings())}><Settings />{tr("设置")}</CommandItem>
          <CommandItem onSelect={() => run(() => { navigate("mcps"); setTimeout(() => window.dispatchEvent(new CustomEvent("hl:new-mcp")), 50) })}><Wrench />{tr("添加 MCP")}</CommandItem>
        </CommandGroup>
        <CommandSeparator />
        {SHOW_DEMOS && <CommandGroup heading={tr("演示")}>
          <CommandItem onSelect={() => run(() => { setFresh(!fresh); navigate("activity") })}><Sparkles />{fresh ? tr("回到有数据的工作区") : tr("首次登录（空工作区）")}</CommandItem>
          {DEMO_PAGES.map((d) => <CommandItem key={d.href} onSelect={() => run(() => { location.assign(d.href) })}><d.icon />{d.label}</CommandItem>)}
        </CommandGroup>}
        <CommandSeparator />
        <CommandGroup heading={tr("外观")}>
          <CommandItem onSelect={() => run(() => setTheme("light"))}><Sun />{tr("浅色")}</CommandItem>
          <CommandItem onSelect={() => run(() => setTheme("dark"))}><Moon />{tr("深色")}</CommandItem>
          <CommandItem onSelect={() => run(() => setTheme("system"))}><Monitor />{tr("跟随系统")}</CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading={tr("语言")}>
          <CommandItem value="中文 Chinese" onSelect={() => run(() => setLang("zh"))}><Languages />中文</CommandItem>
          <CommandItem value="English 英文" onSelect={() => run(() => setLang("en"))}><Languages />English</CommandItem>
        </CommandGroup>
      </CommandList>
      </Command>
    </CommandDialog>
  )
}

// The rail as this person may see it: core's /api/me nav decides (same gates as its routes).
// 自定义 opens the first of 集成 / 技能 / MCP they can reach, and hides when they reach none.
function useSidebar_() {
  const { visible } = useSession()
  const firstCustomize = CUSTOMIZE_IDS.find(visible)
  return SIDEBAR.flatMap((i) => i.id === "customize" ? (firstCustomize ? [{ ...i, href: firstCustomize }] : []) : visible(i.id) ? [i] : [])
}

// Sign out of this device: core ends the session and clears its cookie, then sign-in.
export async function signOut() {
  try { await logout() } finally { window.location.assign("/login") }
}

function AppSidebar({ route }: { route: string }) {
  const { theme, setTheme } = useTheme()
  const sidebar = useSidebar_()
  const { me } = useSession()
  const displayName = me.user.name || me.user.email || tr("账户")
  // The organisation is core's (/api/me); without a name, the workspace's own address.
  const orgName = me.org_name || window.location.hostname.split(".")[0]
  const role = ROLE_LABEL[me.user.role as keyof typeof ROLE_LABEL] ?? me.user.role
  const { open, toggleSidebar } = useSidebar()
  const { fresh, setFresh } = useDemo()
  // Live, the bar is core's period (GET /api/billing/usage); the demo keeps its sample month.
  const usage = useUsage()
  const { live } = useSession()
  const used = fresh ? 0 : byModel.reduce((n, model) => n + model.credits, 0)
  const quotaPercent = live ? Math.round(usage.data?.percent ?? 0) : Math.round((used / 10000) * 10) * 10
  const [now] = useState(() => Date.now())
  const daysRemaining = live
    ? Math.max(0, Math.ceil(((usage.data ? new Date(`${usage.data.period_end.slice(0, 10)}T00:00:00`).getTime() : now) - now) / 86_400_000))
    : Math.max(0, 31 - daily.length)
  const showQuota = !live || !!usage.data
  return (
    <Sidebar collapsible="icon">
      {/* As Claude's: the collapse toggle first, then the wordmark. The toggle is a sidebar item
          like 搜索 below it (32 tall, the same icon, colour and column), and this row is the
          page's top bar's height (56), so the toggle, Stevin, the page's name and its button sit
          on one line, and the bar's hairline falls above 搜索. Collapsed, only the toggle is left. */}
      <SidebarHeader className="h-14 justify-center px-2 py-0">
        <SidebarMenu>
          <SidebarMenuItem className="flex items-center gap-1">
            <SidebarMenuButton tooltip={{ children: open ? tr("收起侧栏") : tr("展开侧栏"), hidden: false }} aria-label={open ? tr("收起侧栏") : tr("展开侧栏")} onClick={toggleSidebar} className="w-auto shrink-0 rounded-lg px-2.5 text-text-secondary">
              <PanelLeft />
            </SidebarMenuButton>
            <a href="/" aria-label="Stevin" className="flex items-center text-foreground group-data-[collapsible=icon]:hidden">
              <StevinWordmark className="h-4 w-auto" />
            </a>
            {/* The organisation you're in, right after the mark (Stevin / the org's name from /api/me); it opens
                设置 → 工作区. Hidden with the mark when the sidebar folds. */}
            <span className="flex min-w-0 items-center gap-1 group-data-[collapsible=icon]:hidden">
              <span className="ml-1 text-muted-foreground/60" aria-hidden="true">/</span>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="sm" onClick={() => openSettings("workspace")} // The whole button moves 3px down, so the name sits on the mark's baseline and
                    // stays centred in its own hover box.
                    className="h-6 min-w-0 translate-y-[3px] px-1.5 text-sm font-medium text-text-secondary hover:text-foreground">
                    <span className="truncate">{orgName}</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{orgName}</TooltipContent>
              </Tooltip>
            </span>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup className="px-2 pt-1">
          <SidebarGroupContent>
            <SidebarMenu className="gap-0.5">
              {/* The one search (as Claude's sidebar has it): opens the ⌘K palette. */}
              <SidebarMenuItem>
                <SidebarMenuButton tooltip={tr("搜索")} className="rounded-lg px-2.5 text-text-secondary" onClick={() => window.dispatchEvent(new CustomEvent("hl:search"))}>
                  <Search /><span>{tr("搜索")}</span><Kbd className="ml-auto group-data-[collapsible=icon]:hidden">⌘K</Kbd>
                </SidebarMenuButton>
              </SidebarMenuItem>
              {sidebar.map((i) => (
                <SidebarMenuItem key={i.id}>
                  <SidebarMenuButton asChild isActive={i.id === "customize" ? CUSTOMIZE_IDS.includes(route) : route === i.id} tooltip={i.label} className="rounded-lg px-2.5 text-text-secondary data-active:text-foreground">
                    <a href={`/${i.href ?? i.id}`}><i.icon /><span>{i.label}</span></a>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="p-2">
        <SidebarMenu>
          {/* As Claude's footer: one line, you and your plan with a ⌄ (the menu), and a gear at
              the right that opens 设置. The organisation is the menu's first line, under your
              name. Collapsed, settings sits above the avatar. */}
          <SidebarMenuItem className="flex items-center gap-1 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:items-start group-data-[collapsible=icon]:gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size="lg" tooltip={tr("账户")} className="h-10 w-auto min-w-0 flex-1 rounded-lg px-2 data-[state=open]:bg-sidebar-accent group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:flex-none group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:rounded-full group-data-[collapsible=icon]:p-0!">
                  <Avatar aria-hidden="true" className="size-7"><AvatarFallback className="text-xs">{displayName.slice(0, 1).toUpperCase()}</AvatarFallback></Avatar>
                  <span className="min-w-0 truncate text-sm group-data-[collapsible=icon]:hidden"><span className="font-medium">{displayName}</span>{me.plan_name && <><span className="mx-1.5 text-muted-foreground/60">/</span><span className="text-muted-foreground">{me.plan_name}</span></>}</span>
                  <ChevronDown className="size-4 shrink-0 text-muted-foreground group-data-[collapsible=icon]:hidden" />
                  <span className="sr-only">{tr("账户")}</span>
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" className="min-w-60">
                {/* Who you are: your name with your plan at the right, then the company and your
                    role in it on one grey line. */}
                <DropdownMenuLabel className="flex flex-col gap-0.5 font-normal">
                  <span className="flex items-center justify-between gap-2 font-medium text-foreground">{displayName}{me.plan_name && <Badge variant="secondary" className="font-normal">{me.plan_name}</Badge>}</span>
                  <span className="text-xs text-muted-foreground">{[me.org_name, role].filter(Boolean).join(" · ")}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {showQuota && <><DropdownMenuItem onSelect={() => openSettings("billing")} className="flex-col items-stretch gap-1.5 py-2">
                  <span className="flex w-full items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>{tr("本月额度 {0}%", [quotaPercent])}</span>
                    <span>{tr("剩 {0} 天", [daysRemaining])}</span>
                  </span>
                  <Progress aria-label={tr("本月额度 {0}%", [quotaPercent])} value={Math.min(100, quotaPercent)} className="h-1 w-full [&_[data-slot=progress-indicator]]:bg-info-border" />
                </DropdownMenuItem>
                <DropdownMenuSeparator /></>}
                <DropdownMenuItem onSelect={() => openSettings()}><Settings />{tr("设置")}</DropdownMenuItem>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger><Sun />{tr("外观")}</DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuRadioGroup value={theme} onValueChange={(v) => setTheme(v as typeof theme)}>
                      <DropdownMenuRadioItem value="light"><Sun />{tr("浅色")}</DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value="dark"><Moon />{tr("深色")}</DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value="system"><Monitor />{tr("跟随系统")}</DropdownMenuRadioItem>
                    </DropdownMenuRadioGroup>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger><Languages />{tr("语言")}</DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuRadioGroup value={lang} onValueChange={(v) => setLang(v as Lang)}>
                      <DropdownMenuRadioItem value="zh">中文</DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value="en">English</DropdownMenuRadioItem>
                    </DropdownMenuRadioGroup>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                {SHOW_DEMOS && <DropdownMenuSub>
                  <DropdownMenuSubTrigger><Sparkles />{tr("演示")}</DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuCheckboxItem checked={fresh} onCheckedChange={(v) => { setFresh(!!v); navigate("activity") }}>{tr("首次登录（空工作区）")}</DropdownMenuCheckboxItem>
                    <DropdownMenuSeparator />
                    {DEMO_PAGES.map((d) => <DropdownMenuItem key={d.href} asChild><a href={d.href}><d.icon />{d.label}</a></DropdownMenuItem>)}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>}
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={() => void signOut()}><LogOut />{tr("退出登录")}</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <SidebarMenuButton tooltip={{ children: tr("设置"), hidden: false }} aria-label={tr("设置")} onClick={() => openSettings()} className="w-auto shrink-0 rounded-lg px-2.5 text-text-secondary group-data-[collapsible=icon]:order-first"><Settings /></SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}

// A page core's nav does not offer this person is no page for them (core's own route would
// 403 it): the same 404 an unknown address gets, rather than a page whose reads all fail.
function PageGate({ id, children }: { id: string; children: React.ReactNode }) {
  const { visible } = useSession()
  return visible(id) ? children : <NotFoundPage />
}

export default function App() {
  const route = usePathRoute()
  // 设置 is a dialog, not a page: an old #account (or #settings) link opens it over 活动.
  useEffect(() => {
    // 设置 is a dialog, and 用量 lives in it (套餐与用量): an old #account, #settings or #usage
    // link opens it over 活动.
    if (route === "account" || route === "settings" || route === "usage") { navigate("activity", { replace: true }); openSettings(route === "usage" ? "billing" : "account") }
  }, [route])
  // The page scrolls in the ScrollArea's viewport, not the window: watch it for the top bar's
  // hairline, and take it back to the top on every new page.
  const scroller = useRef<HTMLDivElement>(null)
  // Kept with the route it was measured on, so a new page starts with no line without a reset.
  const [scrolledOn, setScrolledOn] = useState<string | null>(null)
  const scrolled = scrolledOn === route
  // (Re-attached on every route: sign-in has no shell, so the viewport comes and goes.)
  useEffect(() => {
    const vp = scroller.current?.querySelector<HTMLElement>("[data-slot=scroll-area-viewport]")
    if (!vp) return
    vp.scrollTo(0, 0)
    const on = () => setScrolledOn(vp.scrollTop > 0 ? route : null)
    vp.addEventListener("scroll", on, { passive: true })
    return () => vp.removeEventListener("scroll", on)
  }, [route])
  useShortcuts()
  const [cmdOpen, setCmdOpen] = useState(false)
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); setCmdOpen((o) => !o) }
    }
    const search = () => setCmdOpen(true)
    window.addEventListener("keydown", on)
    window.addEventListener("hl:search", search)
    return () => { window.removeEventListener("keydown", on); window.removeEventListener("hl:search", search) }
  }, [])
  // A second-level page is the list's route plus an id (#automations/41): the same page
  // component draws it, so the list's state survives the round trip.
  const { fresh } = useDemo()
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
  useEffect(() => {
    let label: string
    if (base === "login") label = tr("登录")
    else if (base === "account" || base === "settings" || base === "usage") label = tr("活动")
    else if (!online || base === "offline") label = STATUS.offline.label
    else if (base === "error") label = STATUS.error.label
    else {
      const page = ALL.find((item) => item.id === base)
      label = !page ? STATUS.notfound.label : !sub && CUSTOMIZE_IDS.includes(base) ? tr("自定义|页面") : page.label
    }
    if (cmdOpen && base !== "login") label = tr("搜索")
    document.title = `${label} - Stevin`
  }, [base, sub, cmdOpen, online])
  // Sign in stands alone, outside the shell.
  if (base === "login") return <><LoginPage /><Toaster position="bottom-right" /></>
  // An address that is no page, no network, a page that failed (#offline, #error show the
  // last two on demand): one of the status pages in the shell, under its own title.
  const found = ALL.find((p) => p.id === base)
  const status = !online || base === "offline" ? STATUS.offline : base === "error" ? STATUS.error : found ? undefined : STATUS.notfound
  const cur = found ?? { ...ALL[0], id: base, label: status!.label, page: status!.page }
  const Page = cur.page as React.ComponentType<{ sub?: string }>
  // The demo knows its records' names; live, a page reads its own record (and says when it is
  // missing), so any id on a page that has records passes through under the page's name.
  const detail = sub ? DETAIL_TITLE[cur.id]?.(sub) ?? (isLiveAuth && cur.id in DETAIL_TITLE ? cur.label : undefined) : undefined
  return (
    <SessionGate>
    <TooltipProvider>
      <SidebarProvider style={{ "--sidebar-width": "15rem" } as React.CSSProperties}>
        <AppSidebar route={cur.id} />
        {/* The page is a panel on the sidebar's ground (shadcn's inset sidebar). */}
        {/* The page beside the sidebar, no box around it. It scrolls in shadcn's ScrollArea (a
            thin bar that floats over the page, shown while you scroll). The top bar has no line
            until the page scrolls under it; then it stays at the top with a hairline. */}
        <SidebarInset className="h-svh overflow-hidden">
          {/* Radix wraps the content in a display:table div that grows to fit anything wide; as a
              block, a wide table scrolls in its own box and the page never scrolls sideways. The
              scrollbar sits above the sticky top bar (z-20 over its z-10), so the bar never covers it. */}
          <ScrollArea ref={scroller} type="scroll" className="h-full [&_[data-slot=scroll-area-viewport]>div]:block! [&>[data-slot=scroll-area-scrollbar]]:z-20">
            <header className={cn("sticky top-0 z-10 bg-background/95 backdrop-blur transition-[border-color] border-b",
              scrolled ? "border-border" : "border-transparent")}>
              <div className="mx-auto flex h-14 w-full max-w-[970px] items-center gap-2 px-6">
                {/* On a phone the sidebar is a drawer: this opens it. */}
                <SidebarTrigger className="-ml-2 text-muted-foreground md:hidden" />
                {detail ? (
                  // A second-level page: no breadcrumb (its name is in the page's own head right
                  // under it); as Claude's plugin and connector pages, ← and the list it belongs to.
                  <>
                    <a href={`/${cur.id}`} className="group/back -ml-1.5 flex h-9 min-w-0 items-center gap-2 rounded-md px-1.5 text-xl hover:bg-accent">
                      <ArrowLeft className="size-5 shrink-0 transition-transform group-hover/back:-translate-x-0.5" />
                      <span className="truncate">{cur.label}</span>
                    </a>
                    <h1 className="sr-only">{detail}</h1>
                  </>
                ) : (
                  <h1 className="text-xl font-semibold">{CUSTOMIZE_IDS.includes(cur.id) ? tr("自定义|页面") : cur.label}</h1>
                )}
                <div ref={topBarSlot("title")} id={TOP_BAR_SLOT.title} className="flex items-center gap-2 empty:hidden" />
                <div className="ml-auto flex items-center gap-2">
                  <div ref={topBarSlot("actions")} id={TOP_BAR_SLOT.actions} className="contents" />
                </div>
              </div>
            </header>
            {/* 3 below the bar's line: the first row of every page (its segments, the head's tile, a card)
                starts level with the sidebar's 搜索. */}
            <div className="mx-auto flex w-full max-w-[970px] flex-col px-6 pt-[3px] pb-18">
              {status ? <status.page /> : <PageGate id={cur.id}><Page key={`${cur.id}:${fresh}`} sub={detail ? sub : undefined} /></PageGate>}
            </div>
          </ScrollArea>
        </SidebarInset>
      </SidebarProvider>
      <CommandMenu open={cmdOpen} onOpenChange={setCmdOpen} />
      <SettingsDialog />
      <Toaster position="bottom-right" />
    </TooltipProvider>
    </SessionGate>
  )
}
