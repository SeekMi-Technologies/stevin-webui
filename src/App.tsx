import { useEffect, useState } from "react"
import {
  Activity,
  AudioLines,
  Building2,
  ChartColumn,
  ChevronRight,
  ChevronsUpDown,
  Languages,
  Library,
  Lightbulb,
  Lock,
  LogOut,
  Monitor,
  Moon,
  Plug,
  Settings,
  Sun,
  User,
  Users,
  Wrench,
  Zap,
  LayoutGrid,
} from "lucide-react"

import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Breadcrumb, BreadcrumbItem, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Separator } from "@/components/ui/separator"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { useTheme } from "@/components/theme-provider"
import { StevinMark } from "@/components/brand"
import { tasks } from "@/data"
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
const review = tasks.filter((t) => t.status === "review").length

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

function AppSidebar({ route }: { route: string }) {
  const { theme, setTheme } = useTheme()
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <a href="#activity">
                <div className="flex aspect-square size-8 items-center justify-center"><StevinMark className="size-5 text-foreground" /></div>
                <div className="grid flex-1 text-left leading-tight">
                  <span className="truncate font-medium">Stevin</span>
                  <span className="truncate text-xs text-muted-foreground">SeekMi Technologies</span>
                </div>
              </a>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        {NAV.map((g) => (
          <Collapsible key={g.id} defaultOpen className="group/collapsible">
            <SidebarGroup>
              <SidebarGroupLabel asChild>
                <CollapsibleTrigger>
                  {g.label}
                  <ChevronRight className="ml-auto transition-transform group-data-[state=open]/collapsible:rotate-90" />
                </CollapsibleTrigger>
              </SidebarGroupLabel>
              <CollapsibleContent>
                <SidebarGroupContent>
                  <SidebarMenu>
                    {g.items.map((i) => (
                      <SidebarMenuItem key={i.id}>
                        <SidebarMenuButton asChild isActive={route === i.id} tooltip={i.label}>
                          <a href={`#${i.id}`}><i.icon /><span>{i.label}</span></a>
                        </SidebarMenuButton>
                        {i.id === "activity" && review > 0 && <SidebarMenuBadge>{review}</SidebarMenuBadge>}
                      </SidebarMenuItem>
                    ))}
                  </SidebarMenu>
                </SidebarGroupContent>
              </CollapsibleContent>
            </SidebarGroup>
          </Collapsible>
        ))}
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size="lg">
                  <Avatar className="size-8 rounded-lg"><AvatarFallback className="rounded-lg">陈</AvatarFallback></Avatar>
                  <div className="grid flex-1 text-left leading-tight">
                    <span className="truncate">陈思远</span>
                    <span className="truncate text-xs text-muted-foreground">siyuan.chen@seekmi.ai</span>
                  </div>
                  <ChevronsUpDown className="ml-auto" />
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
  return (
    <TooltipProvider>
      <SidebarProvider>
        <AppSidebar route={cur.id} />
        <SidebarInset>
          <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur">
            <SidebarTrigger className="-ml-1" />
            <Separator orientation="vertical" className="mr-2 data-vertical:h-4" />
            <Breadcrumb>
              <BreadcrumbList>
                <BreadcrumbItem className="hidden md:block">{cur.group}</BreadcrumbItem>
                <BreadcrumbSeparator className="hidden md:block" />
                <BreadcrumbItem><BreadcrumbPage>{cur.label}</BreadcrumbPage></BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
          </header>
          <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col p-4 md:p-6">
            <Page />
          </main>
        </SidebarInset>
      </SidebarProvider>
      <Toaster position="bottom-right" />
    </TooltipProvider>
  )
}
