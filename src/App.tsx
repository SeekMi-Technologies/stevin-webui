import { useEffect, useState } from "react"
import type React from "react"
import { Activity, AudioLines, Building2, ChartColumn, Download, Ellipsis, Languages, LayoutGrid, Library, Lightbulb, Lock, LogOut, Monitor, Moon, Plug, Plus, Settings, Sun, User, Users, Wrench, Zap } from "lucide-react"

import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarHeader, SidebarInset, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarRail, SidebarTrigger } from "@/components/ui/sidebar"
import { Toaster } from "@/components/ui/sonner"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { Button } from "@/components/ui/button"
import { useTheme } from "@/components/theme-provider"
import { StevinMark } from "@/components/brand"
import { AccountPage } from "@/pages/account"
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

const NAV = [
  {
    id: "workspace", label: "工作区", icon: LayoutGrid,
    items: [
      { id: "activity", label: "活动", icon: Activity, page: ActivityPage },
      { id: "live", label: "实时对话", icon: AudioLines, page: LivePage },
      { id: "automations", label: "自动化", icon: Zap, page: AutomationsPage },
      { id: "library", label: "资料库", icon: Library, page: LibraryPage },
    ],
  },
  {
    id: "configure", label: "配置", icon: Settings,
    items: [
      { id: "integrations", label: "集成", icon: Plug, page: IntegrationsPage },
      { id: "mcps", label: "MCP", icon: Wrench, page: McpsPage },
      { id: "skills", label: "技能", icon: Lightbulb, page: SkillsPage },
    ],
  },
  {
    id: "org", label: "组织", icon: Building2,
    items: [
      { id: "people", label: "成员", icon: Users, page: PeoplePage },
      { id: "usage", label: "用量", icon: ChartColumn, page: UsagePage },
      { id: "permissions", label: "权限", icon: Lock, page: PermissionsPage },
    ],
  },
]
const ALL = [...NAV.flatMap((g) => g.items.map((i) => ({ ...i, group: g.label }))), { id: "account", label: "账户", icon: User, page: AccountPage, group: "个人" }]

function useShortcuts() {
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.metaKey || e.ctrlKey || e.altKey || t.closest("input, textarea, select, [contenteditable]")) return
      if (e.key === "/") { e.preventDefault(); document.querySelector<HTMLInputElement>("[data-search]")?.focus() }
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
// new, a download, or a ⋯; each page listens for its event.
const ACTIONS: Record<string, { icon: typeof Plus; label: string; event: string }> = {
  activity: { icon: Plus, label: "新建任务", event: "hl:new-task" },
  automations: { icon: Plus, label: "新建自动化", event: "hl:new-automation" },
  mcps: { icon: Plus, label: "添加自定义 MCP", event: "hl:new-mcp" },
  people: { icon: Download, label: "导出成员", event: "hl:export-people" },
  live: { icon: Ellipsis, label: "更多", event: "hl:live-more" },
}

function AppSidebar({ route }: { route: string }) {
  const { theme, setTheme } = useTheme()
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="px-4 pt-4 pb-2">
        <div className="flex h-6 items-center gap-2 group-data-[collapsible=icon]:justify-center">
          <a href="#activity" className="flex min-w-0 items-center gap-2">
            <StevinMark className="size-[18px] shrink-0 text-foreground" />
            <span className="truncate text-sm font-medium group-data-[collapsible=icon]:hidden">Stevin</span>
          </a>
          <Badge variant="outline" className="rounded-sm px-2 text-text-secondary group-data-[collapsible=icon]:hidden">Free</Badge>
          <SidebarTrigger className="ml-auto text-muted-foreground group-data-[collapsible=icon]:hidden" />
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup className="px-2 pt-2">
          <SidebarGroupContent>
            <SidebarMenu className="gap-0.5">
              {NAV.flatMap((g) => g.items).map((i) => (
                <SidebarMenuItem key={i.id}>
                  <SidebarMenuButton asChild isActive={route === i.id} tooltip={i.label} className="h-9 rounded-lg px-2.5 font-medium">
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
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size="lg" className="h-11 rounded-lg px-2">
                  <Avatar className="size-8"><AvatarFallback>陈</AvatarFallback></Avatar>
                  <div className="grid flex-1 text-left leading-tight">
                    <span className="truncate text-sm">siyuan.chen@seekmi.ai</span>
                    <span className="truncate text-xs text-text-secondary">所有者</span>
                  </div>
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" className="w-(--radix-dropdown-menu-trigger-width) min-w-56">
                <DropdownMenuLabel className="flex items-center gap-2">陈思远 <Badge variant="secondary">所有者</Badge></DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild><a href="#account"><User />账户</a></DropdownMenuItem>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger><Sun />外观</DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuRadioGroup value={theme} onValueChange={(v) => setTheme(v as typeof theme)}>
                      <DropdownMenuRadioItem value="light"><Sun />浅色</DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value="dark"><Moon />深色</DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value="system"><Monitor />跟随系统</DropdownMenuRadioItem>
                    </DropdownMenuRadioGroup>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger><Languages />语言</DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuRadioGroup value="zh">
                      <DropdownMenuRadioItem value="zh">中文</DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value="en">English</DropdownMenuRadioItem>
                    </DropdownMenuRadioGroup>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive"><LogOut />退出登录</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}

export default function App() {
  const route = useHashRoute()
  useShortcuts()
  const cur = ALL.find((p) => p.id === route) ?? ALL[0]
  const Page = cur.page
  const action = ACTIONS[cur.id]
  return (
    <TooltipProvider>
      <SidebarProvider style={{ "--sidebar-width": "15rem" } as React.CSSProperties}>
        <AppSidebar route={cur.id} />
        <SidebarInset>
          {/* The top bar: the page's name, and its own action at the end. 56 tall, white. */}
          <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-popover pr-6 pl-4">
            <SidebarTrigger className="-ml-1 text-muted-foreground md:hidden" />
            <h1 className="px-2 text-base font-semibold">{cur.label}</h1>
            {action && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" className="ml-auto" aria-label={action.label} onClick={() => window.dispatchEvent(new CustomEvent(action.event))}>
                    <action.icon />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{action.label}</TooltipContent>
              </Tooltip>
            )}
          </header>
          {/* The page's column: 922 wide, 32 from the top. */}
          <main className="mx-auto flex w-full max-w-[970px] flex-1 flex-col px-6 pt-8 pb-18">
            <Page />
          </main>
        </SidebarInset>
      </SidebarProvider>
      <Toaster position="bottom-right" />
    </TooltipProvider>
  )
}
