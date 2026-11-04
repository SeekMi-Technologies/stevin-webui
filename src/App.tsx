import { useEffect, useRef, useState } from "react"
import type React from "react"
import { Activity, AudioLines, Building2, ChartColumn, ChevronDown, Download, FileQuestion, Languages, LayoutGrid, Library, Lightbulb, Lock, LogIn, LogOut, Monitor, Moon, PanelLeft, Plug, Plus, Search, Settings, Sparkles, Sun, TriangleAlert, User, UserPlus, Users, WifiOff, Wrench, Zap } from "lucide-react"

import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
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
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb"
import { agentPerms, automations, ruleText, consolePerms, dataPerms, integrations, library, mcpCatalog, mcpInstalled, people, skills, tasks } from "@/data"
import { openSettings, SettingsDialog } from "@/components/settings-dialog"
import { LoginPage, SignupPage } from "@/pages/auth"
import { ErrorPage, NotFoundPage, OfflinePage } from "@/pages/status"
import { useDemo } from "@/demo"
import { TOP_BAR_SLOT } from "@/components/top-bar"
import { ActivityPage } from "@/pages/activity"
import { AutomationsPage } from "@/pages/automations"
import { IntegrationsPage } from "@/pages/integrations"
import { LibraryPage } from "@/pages/library"
import { LivePage } from "@/pages/live"
import { McpsPage } from "@/pages/mcps"
import { PeoplePage } from "@/pages/people"
import { PermissionsPage } from "@/pages/permissions"
import { SkillsPage } from "@/pages/skills"
import { UsagePage } from "@/pages/usage"
import { lang, setLang, tr, type Lang } from "@/i18n"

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
    id: "configure", label: tr("配置"), icon: Settings,
    items: [
      { id: "integrations", label: tr("集成"), icon: Plug, page: IntegrationsPage },
      { id: "mcps", label: "MCP", icon: Wrench, page: McpsPage },
      { id: "skills", label: tr("技能"), icon: Lightbulb, page: SkillsPage },
    ],
  },
  {
    id: "org", label: tr("组织"), icon: Building2,
    items: [
      { id: "people", label: tr("成员"), icon: Users, page: PeoplePage },
      { id: "usage", label: tr("用量"), icon: ChartColumn, page: UsagePage },
      { id: "permissions", label: tr("权限"), icon: Lock, page: PermissionsPage },
    ],
  },
]
const ALL = [...NAV.flatMap((g) => g.items.map((i) => ({ ...i, group: g.label })))]

// The name a second-level page's breadcrumb ends with (undefined: no such entity, show the list).
const DETAIL_TITLE: Record<string, (id: string) => string | undefined> = {
  automations: (id) => (id === "new" ? tr("新建自动化") : automations.find((a) => String(a.id) === id)?.name),
  library: (id) => library.find((l) => String(l.id) === id)?.name,
  integrations: (id) => integrations.find((i) => i.id === id)?.name,
  mcps: (id) => [...mcpInstalled, ...mcpCatalog].find((m) => m.id === id)?.name,
  skills: (id) => (id === "new" ? tr("新建技能") : skills.find((k) => k.id === id)?.name),
}

// The status pages (404, no network, failed) and how the demo reaches them.
const STATUS = {
  notfound: { label: tr("找不到页面"), page: NotFoundPage },
  offline: { label: tr("网络已断开"), page: OfflinePage },
  error: { label: tr("出错了"), page: ErrorPage },
}
const DEMO_PAGES = [
  { hash: "login", label: tr("登录页"), icon: LogIn },
  { hash: "signup", label: tr("注册页"), icon: UserPlus },
  { hash: "nowhere", label: tr("404 页面"), icon: FileQuestion },
  { hash: "offline", label: tr("断网"), icon: WifiOff },
  { hash: "error", label: tr("加载出错"), icon: TriangleAlert },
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

function useHashRoute() {
  const read = () => location.hash.slice(1) || "activity"
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const on = () => setRoute(read())
    window.addEventListener("hashchange", on)
    return () => window.removeEventListener("hashchange", on)
  }, [])
  return route
}

// The page's own action in the top bar, as the console has it: a + that starts something
// new, a download, or a ⋯; each page listens for its event. Every top-bar button is the same
// height as the page head's (32): solid only for the one that makes something (新建 / 创建),
// outline for the rest (导出, 同步仓库, 取消), ghost for an icon (⋯).
const ACTIONS: Record<string, { icon: typeof Plus; label: string; event: string; key?: string; iconOnly?: boolean; secondary?: boolean }> = {
  activity: { icon: Plus, label: tr("新建任务"), event: "hl:new-task", key: "N" },
  automations: { icon: Plus, label: tr("新建自动化"), event: "hl:new-automation" },
  mcps: { icon: Plus, label: tr("添加 MCP"), event: "hl:new-mcp" },
  people: { icon: Download, label: tr("导出"), event: "hl:export-people", secondary: true },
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
  { heading: tr("权限"), items: [...consolePerms, ...agentPerms, ...dataPerms].map((r) => ({ key: `r${r.id}`, label: r.label, hint: r.id, href: "permissions", icon: Lock })) },
]

function ContentGroups({ run }: { run: (fn: () => void) => void }) {
  const search = useCommandState((s) => s.search)
  if (!search) return null
  return CONTENT.map((g) => (
    <CommandGroup key={g.heading} heading={g.heading}>
      {g.items.map((i) => (
        <CommandItem key={i.key} value={`${i.label} ${i.hint} ${i.key}`} onSelect={() => run(() => { location.hash = i.href })}>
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
  const run = (fn: () => void) => { onOpenChange(false); fn() }
  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title={tr("搜索")} description={tr("搜索页面、内容和操作")}>
      <Command>
      <CommandInput placeholder={tr("搜索任务、文件、集成、成员…")} />
      <CommandList>
        <CommandEmpty>{tr("没有找到。")}</CommandEmpty>
        <CommandGroup heading={tr("页面")}>
          {ALL.map((i) => (
            <CommandItem key={i.id} value={`${i.label} ${i.id}`} onSelect={() => run(() => { location.hash = i.id })}>
              <i.icon />{i.label}
            </CommandItem>
          ))}
        </CommandGroup>
        <ContentGroups run={run} />
        <CommandSeparator />
        <CommandGroup heading={tr("操作")}>
          <CommandItem onSelect={() => run(() => { location.hash = "activity"; setTimeout(() => window.dispatchEvent(new CustomEvent("hl:new-task")), 50) })}><Plus />{tr("新建任务")}<CommandShortcut>N</CommandShortcut></CommandItem>
          <CommandItem onSelect={() => run(() => { location.hash = "automations/new" })}><Zap />{tr("新建自动化")}</CommandItem>
          <CommandItem onSelect={() => run(() => openSettings())}><Settings />{tr("设置")}</CommandItem>
          <CommandItem onSelect={() => run(() => { location.hash = "mcps"; setTimeout(() => window.dispatchEvent(new CustomEvent("hl:new-mcp")), 50) })}><Wrench />{tr("添加 MCP")}</CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading={tr("演示")}>
          <CommandItem onSelect={() => run(() => { setFresh(!fresh); location.hash = "activity" })}><Sparkles />{fresh ? tr("回到有数据的工作区") : tr("首次登录（空工作区）")}</CommandItem>
          {DEMO_PAGES.map((d) => <CommandItem key={d.hash} onSelect={() => run(() => { location.hash = d.hash })}><d.icon />{d.label}</CommandItem>)}
        </CommandGroup>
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

function AppSidebar({ route }: { route: string }) {
  const { theme, setTheme } = useTheme()
  const { open, toggleSidebar } = useSidebar()
  const { fresh, setFresh } = useDemo()
  return (
    <Sidebar collapsible="icon">
      {/* As Claude's: the collapse toggle first, then the wordmark. The toggle is a sidebar item
          like 搜索 below it (32 tall, the same icon, colour and column), and this row is the
          page's top bar's height (56), so the toggle, Stevin, the page's name and its button sit
          on one line, and the bar's hairline falls above 搜索. Collapsed, only the toggle is left. */}
      <SidebarHeader className="h-14 justify-center px-2 py-0">
        <SidebarMenu>
          <SidebarMenuItem className="flex items-center gap-1">
            <SidebarMenuButton tooltip={open ? tr("收起侧栏") : tr("展开侧栏")} onClick={toggleSidebar} className="w-auto shrink-0 rounded-lg px-2.5 text-text-secondary">
              <PanelLeft />
            </SidebarMenuButton>
            <a href="#activity" aria-label="Stevin" className="flex items-center text-foreground group-data-[collapsible=icon]:hidden">
              <StevinWordmark className="h-4 w-auto" />
            </a>
            {/* The organisation you're in, right after the mark (Stevin / Kuei); it opens
                设置 → 工作区. Hidden with the mark when the sidebar folds. */}
            <span className="flex min-w-0 items-center gap-1 group-data-[collapsible=icon]:hidden">
              <span className="ml-1 text-muted-foreground/60" aria-hidden="true">/</span>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="sm" onClick={() => openSettings("workspace")} // The whole button moves 3px down, so the name sits on the mark's baseline and
                    // stays centred in its own hover box.
                    className="h-6 min-w-0 translate-y-[3px] px-1.5 text-sm font-medium text-text-secondary hover:text-foreground">
                    <span className="truncate">Kuei</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Kuei</TooltipContent>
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
              {NAV.flatMap((g) => g.items).map((i) => (
                <SidebarMenuItem key={i.id}>
                  <SidebarMenuButton asChild isActive={route === i.id} tooltip={i.label} className="rounded-lg px-2.5 text-text-secondary data-active:text-foreground">
                    <a href={`#${i.id}`}><i.icon /><span>{i.label}</span></a>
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
              name. Collapsed, only the avatar is left. */}
          <SidebarMenuItem className="flex items-center gap-1">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton className="h-10 w-auto min-w-0 flex-1 rounded-lg px-2 data-[state=open]:bg-sidebar-accent group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:rounded-full group-data-[collapsible=icon]:p-0!">
                  <Avatar className="size-7 group-data-[collapsible=icon]:size-8"><AvatarFallback className="text-xs">{tr("陈")}</AvatarFallback></Avatar>
                  <span className="min-w-0 truncate text-sm"><span className="font-medium">{tr("陈思远")}</span><span className="mx-1.5 text-muted-foreground/60" aria-hidden="true">/</span><span className="text-muted-foreground">Pro</span></span>
                  <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" className="min-w-60">
                {/* Who you are: your name with your plan at the right, then the company and your
                    role in it on one grey line. */}
                <DropdownMenuLabel className="flex flex-col gap-0.5 font-normal">
                  <span className="flex items-center justify-between gap-2 font-medium text-foreground">{tr("陈思远")}<Badge variant="secondary" className="font-normal">Pro</Badge></span>
                  <span className="text-xs text-muted-foreground">{tr("Kuei · 所有者")}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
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
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger><Sparkles />{tr("演示")}</DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuCheckboxItem checked={fresh} onCheckedChange={(v) => { setFresh(!!v); location.hash = "activity" }}>{tr("首次登录（空工作区）")}</DropdownMenuCheckboxItem>
                    <DropdownMenuSeparator />
                    {DEMO_PAGES.map((d) => <DropdownMenuItem key={d.hash} asChild><a href={`#${d.hash}`}><d.icon />{d.label}</a></DropdownMenuItem>)}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" asChild><a href="#login"><LogOut />{tr("退出登录")}</a></DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" aria-label={tr("设置")} onClick={() => openSettings()} className="shrink-0 text-muted-foreground hover:text-foreground group-data-[collapsible=icon]:hidden"><Settings /></Button>
              </TooltipTrigger>
              <TooltipContent>{tr("设置")}</TooltipContent>
            </Tooltip>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}

export default function App() {
  const route = useHashRoute()
  // 设置 is a dialog, not a page: an old #account (or #settings) link opens it over 活动.
  useEffect(() => {
    if (route === "account" || route === "settings") { history.replaceState(null, "", "#activity"); window.dispatchEvent(new HashChangeEvent("hashchange")); openSettings() }
  }, [route])
  // The page scrolls in the ScrollArea's viewport, not the window: watch it for the top bar's
  // hairline, and take it back to the top on every new page.
  const scroller = useRef<HTMLDivElement>(null)
  const [scrolled, setScrolled] = useState(false)
  // (Re-attached on every route: sign-in has no shell, so the viewport comes and goes.)
  useEffect(() => {
    const vp = scroller.current?.querySelector<HTMLElement>("[data-slot=scroll-area-viewport]")
    setScrolled(false)
    if (!vp) return
    vp.scrollTo(0, 0)
    const on = () => setScrolled(vp.scrollTop > 0)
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
  const [base, sub] = route.split("/")
  // Sign in and sign up stand alone, outside the shell.
  if (base === "login") return <><LoginPage /><Toaster position="bottom-right" /></>
  if (base === "signup") return <><SignupPage /><Toaster position="bottom-right" /></>
  // An address that is no page, no network, a page that failed (#offline, #error show the
  // last two on demand): one of the status pages in the shell, under its own title.
  const found = ALL.find((p) => p.id === base)
  const status = !online || base === "offline" ? STATUS.offline : base === "error" ? STATUS.error : found ? undefined : STATUS.notfound
  const cur = found ?? { ...ALL[0], id: base, label: status!.label, page: status!.page }
  const Page = cur.page as React.ComponentType<{ sub?: string }>
  const detail = sub ? DETAIL_TITLE[cur.id]?.(sub) : undefined
  const action = detail || status ? undefined : ACTIONS[cur.id]
  return (
    <TooltipProvider>
      <SidebarProvider style={{ "--sidebar-width": "15rem" } as React.CSSProperties}>
        <AppSidebar route={cur.id} />
        {/* The page is a panel on the sidebar's ground (shadcn's inset sidebar). */}
        {/* The page beside the sidebar, no box around it. It scrolls in shadcn's ScrollArea (a
            thin bar that floats over the page, shown while you scroll). The top bar has no line
            until the page scrolls under it; then it stays at the top with a hairline. */}
        <SidebarInset className="h-svh overflow-hidden">
          {/* Radix wraps the content in a display:table div that grows to fit anything wide; as a
              block, a wide table scrolls in its own box and the page never scrolls sideways. */}
          <ScrollArea ref={scroller} type="scroll" className="h-full [&_[data-slot=scroll-area-viewport]>div]:block!">
            <header className={cn("sticky top-0 z-10 bg-background/95 backdrop-blur transition-[border-color] border-b",
              scrolled ? "border-border" : "border-transparent")}>
              <div className="mx-auto flex h-14 w-full max-w-[970px] items-center gap-2 px-6">
                {/* On a phone the sidebar is a drawer: this opens it. */}
                <SidebarTrigger className="-ml-2 text-muted-foreground md:hidden" />
                {detail ? (
                  <Breadcrumb className="min-w-0">
                    <BreadcrumbList className="flex-nowrap text-xl">
                      <BreadcrumbItem><BreadcrumbLink href={`#${cur.id}`}>{cur.label}</BreadcrumbLink></BreadcrumbItem>
                      <BreadcrumbSeparator />
                      <BreadcrumbItem className="min-w-0"><BreadcrumbPage className="truncate font-semibold"><h1>{detail}</h1></BreadcrumbPage></BreadcrumbItem>
                    </BreadcrumbList>
                  </Breadcrumb>
                ) : (
                  <h1 className="text-xl font-semibold">{cur.label}</h1>
                )}
                <div id={TOP_BAR_SLOT.title} className="flex items-center gap-2 empty:hidden" />
                <div className="ml-auto flex items-center gap-2">
                  <div id={TOP_BAR_SLOT.actions} className="contents" />
                  {action && (action.iconOnly ? (
                    <Button variant="ghost" size="icon" aria-label={action.label} onClick={() => window.dispatchEvent(new CustomEvent(action.event))}><action.icon /></Button>
                  ) : (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button variant={action.secondary ? "outline" : "default"} onClick={() => window.dispatchEvent(new CustomEvent(action.event))}>
                          <action.icon data-icon="inline-start" />{action.label}
                        </Button>
                      </TooltipTrigger>
                      {action.key && <TooltipContent className="flex items-center gap-2">{action.label}<Kbd>{action.key}</Kbd></TooltipContent>}
                    </Tooltip>
                  ))}
                </div>
              </div>
            </header>
            <div className="mx-auto flex w-full max-w-[970px] flex-col px-6 pt-4 pb-18">
              {status ? <status.page /> : <Page key={`${cur.id}:${fresh}`} sub={detail ? sub : undefined} />}
            </div>
          </ScrollArea>
        </SidebarInset>
      </SidebarProvider>
      <CommandMenu open={cmdOpen} onOpenChange={setCmdOpen} />
      <SettingsDialog />
      <Toaster position="bottom-right" />
    </TooltipProvider>
  )
}
