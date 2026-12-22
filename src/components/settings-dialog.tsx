import { NoMatch } from "@/components/list-states"
// 设置: a dialog over the page, not a page of its own. Its title and ✕ in a
// bar across the top; on the left a search and the sections in groups (a hairline between
// groups), on the right the chosen section, scrolling on its own. A section is a heading and
// its rows (label and a line on the left, the control on the right, a hairline between rows),
// no cards. Text edits stay in their row; choices confirm before taking effect.
//
// Opened by the user menu, ⌘K, or `openSettings(section)`; an old #account link opens it too.
import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Briefcase, ChevronLeft, ChevronRight, Copy, CreditCard, Eye, EyeOff, Gauge, Check, FileText, LogOut, Mic, MessageCircle, Search, Sparkle, Sun, User, X } from "lucide-react"
import { QRCodeSVG } from "qrcode.react"
import { toast } from "@/lib/toast"
import { DEFAULT_MIC, micOptions, pickMic, saveMic, savedMic } from "@/lib/mic"

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"

import { useNavigationGuard } from "@/components/draft-guard"
import { closeSettings, openSettings, type SectionId } from "@/lib/settings-route"
import { MenuSelect } from "@/components/menu-select"
import { VoicePrompts } from "@/components/voice-prompts"
import { BAR_INSET } from "@/components/scroll-box"
import { SETTING_BADGE, SETTING_BUTTON, SETTING_COMBO_MENU, SETTING_CONTROL, SETTING_GHOST_BUTTON, SETTING_ICON_BUTTON, SETTING_INPUT, SETTING_MENU, SETTING_ROWS, SettingRow } from "@/components/settings"
import { StatusBadge } from "@/components/status"
import { useTheme } from "@/components/theme-provider"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import { ME } from "@/demo"
import { DEMO_WORKSPACE_ADDR } from "@/lib/workspace"
import { lang, setLang, tr, type Lang } from "@/i18n"
import { Written } from "@/components/when"
import { lazyPage } from "@/lib/lazy-page"
import { logout } from "@/lib/auth-api"
import { api, ApiError, errorText } from "@/lib/api"
import { integrationsListQuery } from "@/lib/customize-queries"
import { DEFAULT_MODEL, MODEL_ENDPOINT, type Account, type ModelKind } from "@/lib/account"
import { DEFAULT_ZONE, TIMEZONE_ENDPOINT, zoneChoices, zoneLabel, zoneName } from "@/lib/timezones"
import { ROLE_LABEL, type Role } from "@/lib/domain-labels"
import { useSession } from "@/session"
import { Skeleton, SkeletonGroup } from "@/components/ui/skeleton"

// `find` is what a section holds, so the search reaches a setting by its own name.
const GROUPS: {
  id: "personal" | "workspace"
  label: string
  items: { id: SectionId; label: string; icon: typeof User; find: string[] }[]
}[] = [
  {
    id: "personal",
    label: tr("个人"),
    items: [
      { id: "account", label: tr("账号"), icon: User, find: [tr("头像"), tr("你的名字"), tr("角色"), tr("时区"), tr("工作邮箱"), tr("密码"), tr("在这台设备上退出")] },
      { id: "appearance", label: tr("外观"), icon: Sun, find: [tr("主题"), tr("语言")] },
      { id: "identities", label: tr("聊天身份"), icon: MessageCircle, find: [tr("飞书"), "Lark", "Slack", "WhatsApp", tr("电话")] },
      { id: "voice", label: tr("通话设置"), icon: Mic, find: [tr("麦克风"), tr("麦克风权限")] },
    ],
  },
  {
    id: "workspace",
    label: tr("工作区"),
    items: [
      { id: "workspace", label: tr("工作区"), icon: Briefcase, find: [tr("工作区名称"), tr("工作区地址"), tr("时区")] },
      { id: "models", label: tr("默认模型"), icon: Sparkle, find: [tr("对话模型"), tr("后台任务模型"), tr("自动化模型")] },
      { id: "voice-prompts", label: tr("语音提示词"), icon: FileText, find: [tr("人设"), tr("转交规则")] },
      { id: "plan", label: tr("套餐"), icon: CreditCard, find: [tr("管理订阅")] },
      { id: "billing", label: tr("用量与限额"), icon: Gauge, find: [] },
    ],
  },
]

const MODELS = ["gpt-5.1", "gpt-5.1-mini", "claude-sonnet-4.5", "deepseek-v3.2"]
const MODEL_ROLES = [
  { id: "front", label: tr("对话模型"), desc: tr("用于聊天渠道和实时对话中的即时回复。"), v: "gpt-5.1-mini" },
  { id: "task", label: tr("后台任务模型"), desc: tr("用于后台任务及审批通过后的执行。"), v: "gpt-5.1" },
  { id: "auto", label: tr("自动化模型"), desc: tr("用于按计划时间或事件触发的自动化。"), v: "gpt-5.1" },
]
const IDENTITIES = [
  { ch: tr("飞书"), id: "ou_7f3a…c21e", linked: true },
  { ch: "WhatsApp", id: "+86 138 **** 2046", linked: true },
  { ch: "Lark", id: tr("尚未关联"), linked: false },
]
type SettingsData = {
  name: string; email: string; org: string; addr: string; zone: string; orgZone: string
  models: Record<string, string>; mic: string
}
type EditSession = { active: string | null; dirty: boolean; setActive: (id: string | null) => void; setDirty: (dirty: boolean) => void; request: (action: () => void) => void; close: () => void }
export const EditContext = React.createContext<EditSession | null>(null)
const ValueText = ({ children }: { children: React.ReactNode }) => <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{children}</span>

// The usage charts are read when their section is first opened.
const UsagePage = lazyPage(() => import("@/pages/usage").then((m) => m.UsagePage))
const PlanPage = lazyPage(() => import("@/pages/usage").then((m) => m.PlanPage))

export function SettingsDialog({ section: routeSection }: { section: SectionId | null }) {
  const open = routeSection !== null
  const section = routeSection ?? "account"
  const [q, setQ] = React.useState("")
  const searchInput = React.useRef<HTMLInputElement>(null)
  const [tabsNode, setTabsNode] = React.useState<HTMLDivElement | null>(null)
  const [tabsOverflow, setTabsOverflow] = React.useState(false)
  const [canScrollTabsLeft, setCanScrollTabsLeft] = React.useState(false)
  const [canScrollTabsRight, setCanScrollTabsRight] = React.useState(false)
  const centeredSection = React.useRef<string | null>(null)
  const [data, setData] = React.useState<SettingsData>(() => ({ name: ME.user.name ?? "", email: ME.user.id, org: "Kuei", addr: DEMO_WORKSPACE_ADDR, zone: DEFAULT_ZONE, orgZone: DEFAULT_ZONE, models: Object.fromEntries(MODEL_ROLES.map((m) => [m.id, m.v])), mic: "default" }))
  const [active, setActive] = React.useState<string | null>(null)
  const [dirty, setDirtyState] = React.useState(false)
  const { setDirty: setNavigationDirty } = useNavigationGuard()
  const setDirty = (next: boolean) => {
    if (dirty || next) setNavigationDirty(next)
    setDirtyState(next)
  }
  const [pending, setPending] = React.useState<(() => void) | null>(null)
  const [previousSection, setPreviousSection] = React.useState(routeSection)
  if (routeSection !== previousSection) {
    setPreviousSection(routeSection)
    setActive(null)
    setDirtyState(false)
    setPending(null)
    if (!previousSection || !routeSection) setQ("")
  }
  React.useEffect(() => {
    if (!dirty) return
    return () => setNavigationDirty(false)
  }, [dirty, setNavigationDirty])

  const opener = React.useRef<HTMLElement | null>(null)
  const request = (action: () => void) => {
    if (dirty) { setPending(() => action); return }
    setActive(null)
    action()
  }
  const { live, ready, can } = useSession()
  // Live, the dialog reads the signed-in account from core while it is open.
  const account = useQuery({ queryKey: ["account"], queryFn: () => api<Account>("/api/account"), enabled: live && ready && open })
  // Default models are org-wide and need models:write; core sends no choices without it.
  const shown = (s: { id: SectionId }) => s.id === "voice-prompts" ? live && can("models:write") : !live || s.id !== "models" || !!account.data?.models.choices.length
  const groups = GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((s) => shown(s) && [s.label, ...s.find].some((t) => t.toLowerCase().includes(q.trim().toLowerCase()))),
  })).filter((g) => g.items.length)
  const current = GROUPS.flatMap((g) => g.items).find((s) => s.id === section)!
  const canShowSection = shown(current)
  const loadingSection = live && section === "models" && account.isPending

  const tabCount = groups.reduce((n, g) => n + g.items.length, 0)

  const updateTabsOverflow = React.useCallback((el: HTMLDivElement | null = tabsNode) => {
    if (!el) return
    setTabsOverflow(el.scrollWidth > el.clientWidth + 4)
    setCanScrollTabsLeft(el.scrollLeft > 4)
    setCanScrollTabsRight(el.scrollWidth - el.clientWidth - el.scrollLeft > 4)
  }, [tabsNode])

  React.useEffect(() => {
    if (!open || !tabsNode) return
    const check = () => updateTabsOverflow(tabsNode)
    check()
    const raf = window.requestAnimationFrame(check)
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(check)
    observer?.observe(tabsNode)
    window.addEventListener("resize", check)
    return () => {
      window.cancelAnimationFrame(raf)
      observer?.disconnect()
      window.removeEventListener("resize", check)
    }
  }, [open, tabsNode, q, tabCount, updateTabsOverflow])

  React.useEffect(() => {
    if (!open) {
      centeredSection.current = null
      return
    }
    if (!tabsNode) return
    const raf = window.requestAnimationFrame(() => {
      const activeTab = tabsNode.querySelector<HTMLElement>('[aria-current="page"]')
      if (activeTab) {
        const target = activeTab.getBoundingClientRect().left - tabsNode.getBoundingClientRect().left + tabsNode.scrollLeft - (tabsNode.clientWidth - activeTab.offsetWidth) / 2
        const left = Math.max(0, Math.min(target, tabsNode.scrollWidth - tabsNode.clientWidth))
        tabsNode.scrollTo({ left, behavior: centeredSection.current && centeredSection.current !== section ? "smooth" : "auto" })
      }
      centeredSection.current = section
      updateTabsOverflow(tabsNode)
    })
    return () => window.cancelAnimationFrame(raf)
  }, [open, tabsNode, section, tabCount, tabsOverflow, updateTabsOverflow])

  return (
    <EditContext.Provider value={{ active, dirty, setActive, setDirty, request, close: () => { setDirty(false); closeSettings() } }}>
    <Dialog open={open} onOpenChange={(next) => { if (!next) request(closeSettings) }}>
      <DialogContent showCloseButton={false}
        // Esc leaves a field being edited first; the dialog closes on the next one.
        onEscapeKeyDown={(e) => { if (active) { e.preventDefault(); request(() => {}) } }}
        // The dialog itself takes the focus on opening, so no control wears a focus ring before a key is pressed.
        onOpenAutoFocus={(e) => { opener.current = document.activeElement as HTMLElement | null; e.preventDefault(); (e.currentTarget as HTMLElement).focus() }}
        onCloseAutoFocus={(e) => { if (opener.current?.isConnected) { e.preventDefault(); opener.current.focus() } }}
        className="flex h-[min(85vh,720px)] w-[calc(100%-2rem)] max-w-5xl! flex-col gap-0 overflow-hidden p-0 max-sm:h-svh max-sm:w-full max-sm:max-w-full! max-sm:rounded-none">
        <div className="flex h-12 shrink-0 items-center justify-between border-b pr-2.5 pl-5 max-lg:h-auto max-lg:border-b-0 max-lg:px-4 max-lg:pt-3 max-lg:pb-1">
          <DialogTitle className="text-base font-semibold max-lg:text-lg">{tr("设置")}</DialogTitle>
          <DialogDescription className="sr-only">{tr("你的账号、外观、模型和语音")}</DialogDescription>
          <DialogClose asChild><Button variant="ghost" size="icon-sm" className={SETTING_ICON_BUTTON} aria-label={tr("关闭")}><X /></Button></DialogClose>
        </div>
        <div className="flex min-h-0 flex-1 max-lg:flex-col">
          {/* Desktop: left sidebar; tablet & phone: full-width search + horizontal pill tabs. */}
          <nav aria-label={tr("设置")} className="flex shrink-0 flex-col gap-2.5 border-r p-2.5 lg:w-52 max-lg:gap-2 max-lg:border-r-0 max-lg:border-b max-lg:px-4 max-lg:pt-1.5 max-lg:pb-2.5">
            <InputGroup className="h-7 rounded-lg border-transparent bg-secondary has-[[data-slot=input-group-control]:focus-visible]:border-info-border has-[[data-slot=input-group-control]:focus-visible]:bg-background has-[[data-slot=input-group-control]:focus-visible]:ring-0 max-lg:h-8">
              <InputGroupAddon><Search /></InputGroupAddon>
              <InputGroupInput ref={searchInput} value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("搜索")} aria-label={tr("搜索设置")} className="text-sm leading-5" />
              {q && <InputGroupAddon align="inline-end"><InputGroupButton size="icon-xs" aria-label={tr("清除搜索")} onClick={() => { setQ(""); searchInput.current?.focus() }}><X /></InputGroupButton></InputGroupAddon>}
            </InputGroup>
            <div className="flex min-w-0 items-center gap-1">
              {tabsOverflow && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={tr("向左滚动标签")}
                  disabled={!canScrollTabsLeft}
                  className={cn(SETTING_ICON_BUTTON, "hidden size-7 rounded-lg max-lg:flex")}
                  onClick={() => tabsNode?.scrollBy({ left: -180, behavior: "smooth" })}
                >
                  <ChevronLeft className="size-4" />
                </Button>
              )}
              <div
                ref={setTabsNode}
                onScroll={(e) => updateTabsOverflow(e.currentTarget)}
                className={cn(
                  "flex w-full flex-col gap-1.5 max-lg:w-auto max-lg:min-w-0 max-lg:flex-1 max-lg:flex-row max-lg:flex-nowrap max-lg:items-center max-lg:gap-1 max-lg:overflow-x-auto max-lg:[scrollbar-width:none] max-lg:[&::-webkit-scrollbar]:hidden",
                  canScrollTabsLeft && canScrollTabsRight && "max-lg:[mask-image:linear-gradient(to_right,transparent,black_16px,black_calc(100%_-_16px),transparent)]",
                  canScrollTabsLeft && !canScrollTabsRight && "max-lg:[mask-image:linear-gradient(to_right,transparent,black_16px,black)]",
                  !canScrollTabsLeft && canScrollTabsRight && "max-lg:[mask-image:linear-gradient(to_right,black,black_calc(100%_-_16px),transparent)]",
                )}
              >
                {groups.map((g, i) => (
                  <React.Fragment key={g.id}>
                    {i > 0 && <Separator className="mx-2 my-1 w-auto! max-lg:hidden" />}
                    <div className="flex flex-col gap-0.5 max-lg:contents">
                      {g.items.map((s) => (
                        <Button key={s.id} variant="ghost" aria-current={section === s.id ? "page" : undefined} onClick={() => section !== s.id && request(() => openSettings(s.id))}
                          className={cn(
                            "h-8 justify-start gap-2 rounded-lg px-2.5! font-normal text-text-secondary max-lg:h-8 max-lg:shrink-0 max-lg:whitespace-nowrap max-lg:px-3!",
                            section === s.id && "bg-foreground/10 text-foreground hover:bg-foreground/10"
                          )}>
                          <s.icon data-icon="inline-start" strokeWidth={1.75} className="size-4 max-lg:hidden" />{s.label}
                        </Button>
                      ))}
                    </div>
                  </React.Fragment>
                ))}
                {!groups.length && <NoMatch className="pt-8 max-lg:py-1 max-lg:text-xs">{tr("没有与「{0}」匹配的设置", [q.trim()])}</NoMatch>}
              </div>
              {tabsOverflow && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={tr("向右滚动标签")}
                  disabled={!canScrollTabsRight}
                  className={cn(SETTING_ICON_BUTTON, "hidden size-7 rounded-lg max-lg:flex")}
                  onClick={() => tabsNode?.scrollBy({ left: 180, behavior: "smooth" })}
                >
                  <ChevronRight className="size-4" />
                </Button>
              )}
            </div>
          </nav>
          <ScrollArea className={cn("min-h-0 flex-1", BAR_INSET)}>
            <div className="flex flex-col gap-9 px-8 py-6 max-sm:px-4">
              <h2 className="sr-only">{current.label}</h2>
              {loadingSection ? <SettingsSkeleton /> : !canShowSection
                ? <p className="text-sm text-muted-foreground">{account.error ? errorText(account.error) : tr("你没有权限访问此内容。")}</p>
                : live && LIVE_SECTIONS.includes(section)
                ? <LiveSectionBody key={section} id={section} account={account.data} error={account.error} />
                : <SectionBody key={section} id={section} data={data} setData={setData} phoneEnabled={live ? !!account.data?.phone_enabled : false} />}
              {live && section === "voice" && typeof account.data?.voice.live_url === "string" && <LiveQr url={account.data.voice.live_url} />}
            </div>
          </ScrollArea>
        </div>
      </DialogContent>
    </Dialog>
    <AlertDialog open={!!pending} onOpenChange={(next) => !next && setPending(null)}>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>{tr("放弃未保存的修改？")}</AlertDialogTitle><AlertDialogDescription>{tr("修改尚未保存。离开后将恢复之前的设置。")}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>{tr("继续编辑")}</AlertDialogCancel><AlertDialogAction onClick={() => { const action = pending; setPending(null); setActive(null); setDirty(false); action?.() }}>{tr("放弃修改")}</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </EditContext.Provider>
  )
}

function BlockHead({ title, description, action }: { title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex flex-col gap-1">
        <h3 className="text-base font-semibold tracking-[-0.01em]">{title}</h3>
        {description && <p className="text-xs leading-5 text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  )
}

// A block of rows under a heading (Profile, Where you're logged in…), an action at its right.
export function Block({ title, description, action, children }: { title: string; description?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <BlockHead title={title} description={description} action={action} />
      <FieldGroup className={SETTING_ROWS}>{children}</FieldGroup>
    </section>
  )
}

// One setting while core answers: its name and a line about it, the control on the right.
function SettingRowSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label={tr("加载中")} className="flex items-center justify-between gap-4">
      <div className="flex flex-col gap-2"><Skeleton className="h-3.5 w-24" /><Skeleton className="h-3 w-56 max-w-full" /></div>
      <Skeleton className="h-7 w-24 shrink-0 rounded-lg" />
    </div>
  )
}
// A section while core answers: two blocks of settings, laid out as the real ones are.
function SettingsSkeleton() {
  return (
    <div className="flex flex-col gap-9">
      {[3, 2].map((rows, b) => (
        <section key={b} className="flex flex-col gap-2.5">
          <div className="flex flex-col gap-2"><Skeleton className="h-4 w-20" /><Skeleton className="h-3 w-48" /></div>
          <div className="flex flex-col *:min-h-12 *:py-2">{Array.from({ length: rows }, (_, i) => <SettingRowSkeleton key={i} />)}</div>
        </section>
      ))}
    </div>
  )
}

// Text fields edit in place; direct choices ask for confirmation before committing.
function RowAction({ label, className, children, ...props }: React.ComponentProps<typeof Button> & { label: string }) {
  return <Tooltip><TooltipTrigger asChild><Button size="icon-sm" variant="ghost" aria-label={label} className={cn(SETTING_ICON_BUTTON, className)} {...props}>{children}</Button></TooltipTrigger><TooltipContent>{label}</TooltipContent></Tooltip>
}
const PASSWORD_RULES = [
  { test: (v: string) => v.length >= 8, label: () => tr("至少 8 个字符"), error: () => tr("密码至少需要 8 个字符。") },
  { test: (v: string) => /\d/.test(v), label: () => tr("至少包含 1 个数字"), error: () => tr("密码至少需要包含 1 个数字。") },
  { test: (v: string) => /[^A-Za-z0-9\s]/.test(v), label: () => tr("至少包含 1 个特殊字符"), error: () => tr("密码至少需要包含 1 个特殊字符。") },
] as const

function validatePassword(value: string) {
  return PASSWORD_RULES.find((rule) => !rule.test(value))?.error()
}

function EmailSetting({ value, onSave }: { value: string; onSave: (email: string) => void | Promise<unknown> }) {
  const session = React.useContext(EditContext)!
  const [open, setOpen] = React.useState(false)
  const [draft, setDraft] = React.useState(value)
  const [error, setError] = React.useState<string>()
  const [saving, setSaving] = React.useState(false)
  const trimmed = draft.trim()
  const dirty = trimmed !== value.trim()
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)

  const openDialog = () => {
    session.request(() => {
      setDraft(value)
      setError(undefined)
      setOpen(true)
    })
  }

  return <>
    <SettingRow inline label={tr("工作邮箱")}>
      <ValueText>{value || "—"}</ValueText>
      <Button type="button" variant="secondary" className={SETTING_BUTTON} onClick={openDialog}>{tr("更改")}</Button>
    </SettingRow>
    <Dialog open={open} onOpenChange={(next) => { if (!saving) setOpen(next) }}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{tr("更改工作邮箱")}</DialogTitle>
          <DialogDescription>{tr("用于登录控制台以及接收验证码和通知。")}</DialogDescription>
        </DialogHeader>
        <form noValidate className="flex flex-col gap-4" onSubmit={(e) => {
          e.preventDefault()
          if (!dirty) return
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
            setError(tr("请输入有效的邮箱地址。"))
            return
          }
          const saved = onSave(trimmed)
          if (!saved) { setOpen(false); toast.success(tr("已保存")); return }
          setSaving(true)
          saved.then(() => { setOpen(false); toast.success(tr("已保存")) }, (err: unknown) => setError(errorText(err))).finally(() => setSaving(false))
        }}>
          <Field data-invalid={!!error || undefined}>
            <FieldLabel htmlFor="s-email">{tr("工作邮箱")}</FieldLabel>
            <Input
              id="s-email"
              type="email"
              placeholder="name@example.com"
              autoComplete="email"
              autoFocus
              disabled={saving}
              value={draft}
              onChange={(e) => { setDraft(e.target.value); setError(undefined) }}
              aria-invalid={!!error || undefined}
              aria-describedby={error ? "s-email-error" : undefined}
            />
            {error && <FieldError id="s-email-error" className="text-xs">{error}</FieldError>}
          </Field>
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={saving} onClick={() => setOpen(false)}>{tr("取消")}</Button>
            <Button type="submit" disabled={!dirty || !valid || saving}>{saving && <Spinner aria-hidden="true" />}{tr("保存")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  </>
}

function PasswordSetting({ mustChange, onSave }: { mustChange?: boolean; onSave: (password: string) => void | Promise<unknown> }) {
  const session = React.useContext(EditContext)!
  const [open, setOpen] = React.useState(false)
  const [draft, setDraft] = React.useState("")
  const [show, setShow] = React.useState(false)
  const [error, setError] = React.useState<string>()
  const [saving, setSaving] = React.useState(false)
  const allOk = PASSWORD_RULES.every((rule) => rule.test(draft))

  const openDialog = () => {
    session.request(() => {
      setDraft("")
      setShow(false)
      setError(undefined)
      setOpen(true)
    })
  }

  return <>
    <SettingRow inline label={tr("密码")} description={mustChange ? tr("修改密码后，所有设备都将退出登录，需要重新登录。") : undefined}>
      <ValueText>••••••••</ValueText>
      <Button type="button" variant="secondary" className={SETTING_BUTTON} onClick={openDialog}>{tr("更改")}</Button>
    </SettingRow>
    <Dialog open={open} onOpenChange={(next) => { if (!saving) setOpen(next) }}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{tr("修改密码")}</DialogTitle>
          <DialogDescription>{tr("修改密码后，所有设备都将退出登录，需要重新登录。")}</DialogDescription>
        </DialogHeader>
        <form noValidate className="flex flex-col gap-4" onSubmit={(e) => {
          e.preventDefault()
          const invalid = validatePassword(draft)
          if (invalid) { setError(invalid); return }
          const saved = onSave(draft)
          if (!saved) { setOpen(false); toast.success(tr("已保存")); return }
          setSaving(true)
          saved.then(() => setOpen(false), (err: unknown) => setError(errorText(err))).finally(() => setSaving(false))
        }}>
          <Field data-invalid={!!error || undefined}>
            <FieldLabel htmlFor="s-password">{tr("新密码")}</FieldLabel>
            <div className="relative">
              <Input
                id="s-password"
                type={show ? "text" : "password"}
                className="pr-9"
                autoComplete="new-password"
                autoFocus
                disabled={saving}
                value={draft}
                onChange={(e) => { setDraft(e.target.value); setError(undefined) }}
                aria-invalid={!!error || undefined}
                aria-describedby={error ? "s-password-error" : undefined}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="absolute inset-y-0 right-0.5 my-auto text-muted-foreground hover:bg-transparent hover:text-foreground active:translate-y-0! aria-pressed:text-foreground dark:hover:bg-transparent"
                aria-label={show ? tr("隐藏密码") : tr("显示密码")}
                aria-pressed={show}
                disabled={saving}
                onClick={() => setShow((v) => !v)}
              >
                {show ? <EyeOff /> : <Eye />}
              </Button>
            </div>
            <ul className="mt-1 flex flex-col gap-1 text-xs" aria-label={tr("密码要求")}>
              {PASSWORD_RULES.map((rule) => {
                const ok = rule.test(draft)
                return (
                  <li key={rule.label()} className={cn("flex items-center gap-1.5 transition-colors", ok ? "text-success" : "text-muted-foreground")}>
                    <span aria-hidden="true" className="inline-flex size-3.5 shrink-0 items-center justify-center">
                      {ok ? <Check className="size-3.5" /> : <span className="size-1 rounded-full bg-current opacity-60" />}
                    </span>
                    {rule.label()}
                  </li>
                )
              })}
            </ul>
            {error && <FieldError id="s-password-error" className="text-xs">{error}</FieldError>}
          </Field>
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={saving} onClick={() => setOpen(false)}>{tr("取消")}</Button>
            <Button type="submit" disabled={!allOk || saving}>{saving && <Spinner aria-hidden="true" />}{tr("保存密码")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  </>
}

function TextSetting({ id, label, description, value, onSave, type = "text", suffix, validate }: {
  id: string; label: string; description?: string; value: string; onSave: (value: string) => void | Promise<unknown>
  type?: "text" | "email" | "password"; suffix?: string; validate?: (value: string) => string | undefined
}) {
  const session = React.useContext(EditContext)!
  const editing = session.active === id
  const [draft, setDraft] = React.useState(value)
  const [error, setError] = React.useState<string>()
  const [saving, setSaving] = React.useState(false)
  const editRef = React.useRef<HTMLButtonElement>(null)
  // Which row is being edited when a save comes back: another row may be open by then.
  const activeRef = React.useRef(session.active)
  React.useEffect(() => { activeRef.current = session.active })
  const finish = () => { setDraft(value); setError(undefined); session.setActive(null); session.setDirty(false); requestAnimationFrame(() => editRef.current?.focus()) }
  return <form onSubmit={(e) => {
    e.preventDefault()
    if (!editing || !session.dirty) return
    const invalid = validate?.(draft)
    if (invalid) { setError(invalid); return }
    const saved = onSave(type === "password" ? draft : draft.trim())
    if (!saved) { finish(); toast.success(tr("已保存")); return }
    // A save that goes to core keeps the row open until core answers, and shows its refusal.
    setSaving(true)
    // The row stays locked until core answers, so a later edit can't be cleared by this one.
    saved.then(() => { if (activeRef.current === id) finish(); toast.success(tr("已保存")) }, (e: unknown) => setError(errorText(e))).finally(() => setSaving(false))
  }}>
    <SettingRow label={label} htmlFor={editing ? id : undefined} description={description} error={error}>
      {editing ? <div className="flex flex-wrap items-center justify-end gap-1.5">
        <Input id={id} type={type} aria-invalid={!!error || undefined} aria-describedby={[description && `${id}-description`, error && `${id}-error`].filter(Boolean).join(" ") || undefined} readOnly={saving} value={draft} onChange={(e) => { setDraft(e.target.value); setError(undefined); session.setDirty(e.target.value !== value) }} autoFocus required minLength={type === "password" ? 8 : undefined} autoComplete={type === "password" ? "new-password" : "off"} className={cn(SETTING_INPUT, "w-44 sm:w-52")} />
        {suffix && <span className="text-xs text-muted-foreground">{suffix}</span>}
        <RowAction label={tr("取消修改{0}", [label])} type="button" disabled={saving} onClick={finish}><X /></RowAction>
        <RowAction label={tr("确认修改{0}", [label])} type="submit" disabled={!session.dirty || saving}><Check /></RowAction>
      </div> : <>
        <ValueText>{type === "password" ? "••••••••" : `${value}${suffix ?? ""}`}</ValueText>
        <Button ref={editRef} type="button" variant="secondary" className={SETTING_BUTTON} onClick={() => session.request(() => { setDraft(value); setError(undefined); session.setActive(id) })}>{tr("更改")}</Button>
      </>}
    </SettingRow>
  </form>
}

function ConfirmSetting<T extends string | boolean>({ label, description, hint, value, display, onSave, children, immediate = false, quiet = false }: {
  label: string; description?: string; hint?: string; value: T; display: (v: T) => string; onSave: (v: T) => void; immediate?: boolean; quiet?: boolean
  children: (value: T, select: (v: T) => void) => React.ReactNode
}) {
  const session = React.useContext(EditContext)!
  const [pending, setPending] = React.useState<{ value: T } | null>(null)
  return <>
    <SettingRow label={label} description={description} hint={hint} inline={typeof value === "boolean"}>
      {children(value, (next) => { if (next !== value) session.request(() => { if (immediate) { onSave(next); if (!quiet) toast.success(tr("已保存")) } else setPending({ value: next }) }) })}
    </SettingRow>
    <AlertDialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>{tr("确认修改{0}？", [label])}</AlertDialogTitle><AlertDialogDescription>{pending && tr("将「{0}」从「{1}」改为「{2}」。", [label, display(value), display(pending.value)])}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>{tr("取消")}</AlertDialogCancel><AlertDialogAction onClick={() => { if (!pending) return; onSave(pending.value); setPending(null); toast.success(tr("已保存")) }}>{tr("确认")}</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </>
}

function SectionBody({ id, data, setData, phoneEnabled }: { id: SectionId; data: SettingsData; setData: React.Dispatch<React.SetStateAction<SettingsData>>; phoneEnabled: boolean }) {
  const { theme, setTheme } = useTheme()
  const session = React.useContext(EditContext)!
  if (id === "account") return <>
    <Block title={tr("个人资料")}>
      <SettingRow inline label={tr("头像")}><Avatar className="size-9"><AvatarFallback>{data.name.slice(0, 1).toUpperCase()}</AvatarFallback></Avatar></SettingRow>
      <TextSetting id="s-name" label={tr("你的名字")} value={data.name} onSave={(name) => setData((d) => ({ ...d, name }))} validate={(v) => !v.trim() ? tr("请输入你的名字。") : undefined} />
      <SettingRow inline label={tr("角色")}><Badge variant="secondary" className={SETTING_BADGE}>{tr("所有者")}</Badge></SettingRow>
      {([[tr("加入于"), <Written key="j" text={tr("3月12日 10:26")} className="" />], [tr("上次登录"), tr("今天 09:14 · Chrome")]] as [string, React.ReactNode][]).map(([k, v]) => <SettingRow key={k} inline label={k}><ValueText>{v}</ValueText></SettingRow>)}
      <ZoneSetting hint={tr("Stevin 按这个时区理解「明天」「下午 3 点」。没选时跟随工作区的时区。")} value={data.zone} tag={tr("跟随工作区|时区")} zone={data.orgZone === DEFAULT_ZONE ? "America/Los_Angeles" : data.orgZone} onSave={(zone) => setData((d) => ({ ...d, zone }))} />
    </Block>
    <Block title={tr("登录凭据")}>
      <EmailSetting value={data.email} onSave={(email) => setData((d) => ({ ...d, email }))} />
      <PasswordSetting onSave={() => {}} />
    </Block>
    <Block title={tr("退出登录")} description={tr("仅退出当前设备。修改密码会退出所有设备。")}>
      <SettingRow inline label={tr("在这台设备上退出")}><Button type="button" variant="secondary" className={SETTING_BUTTON} onClick={() => session.request(() => { session.close(); void logout().then(() => window.location.assign("/login"), () => toast.error(tr("网络错误，请重试。"))) })}><LogOut data-icon="inline-start" />{tr("退出登录")}</Button></SettingRow>
    </Block>
  </>
  if (id === "workspace") return <Block title={tr("工作区")} description={tr("名称和地址的修改对整个工作区生效。")}>
    <TextSetting id="s-org" label={tr("工作区名称")} value={data.org} onSave={(org) => setData((d) => ({ ...d, org }))} validate={(v) => !v.trim() ? tr("请输入工作区名称。") : undefined} />
    <TextSetting id="s-address" label={tr("工作区地址")} value={data.addr} suffix=".stevin.app" description={session.active === "s-address" ? tr("小写字母和数字，以字母开头。") : undefined} onSave={(addr) => setData((d) => ({ ...d, addr }))} validate={(v) => !/^[a-z][a-z0-9]*$/.test(v.trim()) ? tr("只能用小写字母和数字，并以字母开头。") : undefined} />
    <ZoneSetting hint={tr("成员没选自己的时区时用这个。")} value={data.orgZone} tag={tr("部署默认|时区")} zone={"America/Los_Angeles"} onSave={(orgZone) => setData((d) => ({ ...d, orgZone }))} />
  </Block>
  if (id === "plan") return <section className="flex flex-col gap-3"><BlockHead title={tr("套餐")} description={tr("对整个工作区生效。")} /><React.Suspense fallback={<SkeletonGroup aria-label={tr("加载中")} className="flex flex-col gap-3"><Skeleton className="h-24 w-full" /><Skeleton className="h-40 w-full" /></SkeletonGroup>}><PlanPage /></React.Suspense></section>
  if (id === "billing") return <section className="flex flex-col gap-3"><BlockHead title={tr("用量与限额")} description={tr("本计费周期内整个工作区的用量和已含额度。")} /><React.Suspense fallback={<SkeletonGroup aria-label={tr("加载中")} className="flex flex-col gap-3"><Skeleton className="h-24 w-full" /><Skeleton className="h-40 w-full" /></SkeletonGroup>}><UsagePage /></React.Suspense></section>
  if (id === "appearance") return <Block title={tr("外观")} description={tr("只影响这台设备上的浏览器。")}>
    <ConfirmSetting immediate label={tr("主题")} value={theme} display={(v) => ({ light: tr("浅色"), dark: tr("深色"), system: tr("跟随系统") })[v]} onSave={setTheme}>
      {(value, select) => <MenuSelect value={value} onValueChange={(v) => select(v as typeof theme)} label={tr("主题")} align="end" className={SETTING_CONTROL} contentClassName={SETTING_MENU} options={[{ value: "light", label: tr("浅色") }, { value: "dark", label: tr("深色") }, { value: "system", label: tr("跟随系统") }]} />}
    </ConfirmSetting>
    <ConfirmSetting immediate label={tr("语言")} value={lang} display={(v) => v === "zh" ? "中文" : "English"} onSave={setLang}>
      {(value, select) => <MenuSelect value={value} onValueChange={(v) => select(v as Lang)} label={tr("语言")} align="end" className={SETTING_CONTROL} contentClassName={SETTING_MENU} options={[{ value: "zh", label: "中文" }, { value: "en", label: "English" }]} />}
    </ConfirmSetting>
  </Block>
  if (id === "models") return <Block title={tr("默认模型")} description={tr("对整个工作区生效。")}>
    {MODEL_ROLES.map((m) => <ConfirmSetting immediate key={m.id} label={m.label} description={m.desc} value={data.models[m.id]} display={(v) => v} onSave={(model) => setData((d) => ({ ...d, models: { ...d.models, [m.id]: model } }))}>
      {(value, select) => <MenuSelect value={value} onValueChange={select} label={m.label} align="end" className={SETTING_CONTROL} contentClassName={SETTING_MENU} options={MODELS.map((x) => ({ value: x, label: x }))} />}
    </ConfirmSetting>)}
  </Block>
  if (id === "identities") return <Block title={tr("聊天身份")} description={tr("关联的聊天身份用于识别你在不同渠道中的账号。")}>{IDENTITIES.map((x) => <SettingRow key={x.ch} inline label={x.ch} description={<span className="font-mono">{x.id}</span>}>{x.linked ? <StatusBadge tone="ok">{tr("已关联")}</StatusBadge> : <><StatusBadge tone="idle">{tr("未关联")}</StatusBadge><Button variant="secondary" className={SETTING_BUTTON} onClick={() => toast(tr("在 {0} 里打开 Stevin 发一句话，就会关联上", [x.ch]))}>{tr("关联")}</Button></>}</SettingRow>)}</Block>
  if (id === "voice") return <>
    <Block title={tr("通话设置")} description={tr("只保存在这台设备的浏览器里。")}>
      <MicChoice />
      <MicPermission />
    </Block>
  </>
  if (id === "voice-prompts") return <VoicePrompts phoneEnabled={phoneEnabled} />
  return null
}

// A timezone picker: DEFAULT_ZONE means "not chosen", shown as the configured fallback.
function ZoneSetting({ hint, value, tag, zone, onSave }: { hint: string; value: string; tag: string; zone: string; onSave: (v: string) => void }) {
  const options = React.useMemo(() => [
    { value: DEFAULT_ZONE, label: <span className="whitespace-nowrap">{zoneLabel(zone)}<span className="ml-2 text-xs text-muted-foreground">{tag}</span></span>, selected: zoneName(zone) },
    ...zoneChoices(value === DEFAULT_ZONE ? null : value).map((o) => ({ ...o, selected: zoneName(o.value) })),
  ], [tag, zone, value])
  const display = (v: string) => zoneName(v === DEFAULT_ZONE ? zone : v)
  return <ConfirmSetting immediate quiet label={tr("时区")} hint={hint} value={value} display={display} onSave={onSave}>
    {(v, select) => <MenuSelect value={v} onValueChange={select} label={tr("时区")} className={SETTING_CONTROL} align="end" contentClassName={SETTING_COMBO_MENU} options={options} />}
  </ConfirmSetting>
}

const LIVE_SECTIONS: SectionId[] = ["account", "workspace", "models", "identities"]
const MODEL_KINDS: { kind: ModelKind; label: string; desc: string }[] = [
  { kind: "chat", label: MODEL_ROLES[0].label, desc: MODEL_ROLES[0].desc },
  { kind: "task", label: MODEL_ROLES[1].label, desc: MODEL_ROLES[1].desc },
  { kind: "automation", label: MODEL_ROLES[2].label, desc: MODEL_ROLES[2].desc },
]

// The sections core owns, from GET /api/account. Name, organization and address have no write
// in core yet, so they read only; appearance and voice stay in this browser (SectionBody).
function LiveSectionBody({ id, account, error }: { id: SectionId; account?: Account; error: unknown }) {
  const { me, can } = useSession()
  const session = React.useContext(EditContext)!
  const queries = useQueryClient()
  const integrationsQuery = useQuery({ ...integrationsListQuery(lang), enabled: id === "identities" })
  const credentials = useMutation({
    mutationFn: (body: { email?: string; password?: string }) => api("/api/account/credentials", { method: "POST", body }),
    onSuccess: (_, body) => {
      // A new password signs every session out, this one too.
      if (body.password) { session.close(); toast.success(tr("密码已修改，请重新登录")); window.setTimeout(() => window.location.assign("/login"), 800); return }
      void queries.invalidateQueries({ queryKey: ["account"] })
      void queries.invalidateQueries({ queryKey: ["me"] })
    },
  })
  const zone = useMutation({
    mutationFn: ({ scope, value }: { scope: keyof typeof TIMEZONE_ENDPOINT; value: string }) => api(TIMEZONE_ENDPOINT[scope], { method: "PUT", body: { timezone: value === DEFAULT_ZONE ? null : value } }),
    onSuccess: () => { toast(tr("已保存")); void queries.invalidateQueries({ queryKey: ["me"] }) },
    onError: (e) => toast.error(errorText(e)),
  })
  const orgZone = me.org_timezone || me.default_timezone || "America/Los_Angeles"
  const model = useMutation({
    mutationFn: ({ kind, value }: { kind: ModelKind; value: string }) => api(MODEL_ENDPOINT[kind], { method: "PUT", body: { model: value === DEFAULT_MODEL ? null : value } }),
    onSuccess: () => { toast.success(tr("已保存")); void queries.invalidateQueries({ queryKey: ["account"] }) },
    onError: (e) => toast.error(errorText(e)),
  })
  if (error) return <p className="text-sm text-destructive">{errorText(error)}</p>
  if (!account) return <SettingsSkeleton />
  const person = account.account
  const name = person?.name || me.user.name || person?.email || ""
  const role = ROLE_LABEL[me.user.role as Role] ?? me.user.role

  if (id === "account") return <>
    <Block title={tr("个人资料")}>
      <SettingRow inline label={tr("头像")}><Avatar className="size-9"><AvatarFallback>{name.slice(0, 1).toUpperCase()}</AvatarFallback></Avatar></SettingRow>
      <SettingRow inline label={tr("你的名字")}><ValueText>{name || "—"}</ValueText></SettingRow>
      <SettingRow inline label={tr("角色")}><Badge variant="secondary" className={SETTING_BADGE}>{role}</Badge></SettingRow>
      <ZoneSetting hint={tr("Stevin 按这个时区理解「明天」「下午 3 点」。没选时跟随工作区的时区。")} value={me.user.timezone || DEFAULT_ZONE} tag={tr("跟随工作区|时区")} zone={orgZone} onSave={(value) => zone.mutate({ scope: "personal", value })} />
    </Block>
    <Block title={tr("登录凭据")} description={account.must_change_password ? tr("首次登录请先设置自己的密码。") : undefined}>
      <EmailSetting value={person?.email ?? ""} onSave={(email) => credentials.mutateAsync({ email })} />
      <PasswordSetting mustChange={account.must_change_password} onSave={(password) => credentials.mutateAsync({ password })} />
    </Block>
    <Block title={tr("退出登录")} description={tr("仅退出当前设备。修改密码会退出所有设备。")}>
      <SettingRow inline label={tr("在这台设备上退出")}><Button type="button" variant="secondary" className={SETTING_BUTTON} onClick={() => session.request(() => { session.close(); void logout().then(() => window.location.assign("/login"), () => toast.error(tr("网络错误，请重试。"))) })}><LogOut data-icon="inline-start" />{tr("退出登录")}</Button></SettingRow>
    </Block>
  </>
  if (id === "workspace") return <Block title={tr("工作区")} description={tr("对整个工作区生效。")}>
    <SettingRow inline label={tr("工作区名称")}><ValueText>{me.org_name || "—"}</ValueText></SettingRow>
    <SettingRow inline label={tr("工作区地址")}><ValueText>{window.location.host}</ValueText></SettingRow>
    {can("models:write")
      ? <ZoneSetting hint={tr("成员没选自己的时区时用这个。")} value={me.org_timezone || DEFAULT_ZONE} tag={tr("部署默认|时区")} zone={me.default_timezone || "America/Los_Angeles"} onSave={(value) => zone.mutate({ scope: "org", value })} />
      : <SettingRow inline label={tr("时区")} hint={tr("成员没选自己的时区时用这个。")}><ValueText>{zoneName(orgZone)}</ValueText></SettingRow>}
  </Block>
  if (id === "models") {
    const m = account.models
    const options = (kind: ModelKind) => [
      { value: DEFAULT_MODEL, label: tr("部署默认（{0}）", [m.deployment_default]) },
      ...m.choices.map((c) => ({ value: c.id, label: c.display_name })),
      ...(m.unavailable[kind] ? [{ value: m.unavailable[kind]!.id, label: tr("{0}（不可用）", [m.unavailable[kind]!.display_name]) }] : []),
    ]
    const label = (kind: ModelKind, v: string) => options(kind).find((o) => o.value === v)?.label ?? v
    return <Block title={tr("默认模型")} description={tr("对整个工作区生效。")}>
      {MODEL_KINDS.map(({ kind, label: title, desc }) => <ConfirmSetting immediate key={kind} label={title} description={desc} value={m[kind] ?? DEFAULT_MODEL} display={(v) => label(kind, v)} onSave={(value) => model.mutate({ kind, value })} quiet>
        {(value, select) => <MenuSelect value={value} onValueChange={select} label={title} align="end" className={SETTING_CONTROL} contentClassName={SETTING_MENU} options={options(kind)} />}
      </ConfirmSetting>)}
    </Block>
  }
  if (id === "identities") {
    const ids = account.identities
    const integrations = integrationsQuery.data?.integrations
    const feishuConnected = integrations?.some((p) => p.id === "feishu" && p.connected)
    const larkConnected = integrations?.some((p) => p.id === "lark" && p.connected)
    const showFeishu = ids.feishu_available !== undefined
      ? ids.feishu_available
      : !!ids.feishu_open_id || (integrations ? !!(feishuConnected || larkConnected) : true)
    const isLark = Boolean(larkConnected && !feishuConnected)
    const feishuLabel = isLark ? "Lark" : tr("飞书")
    const hasAnyChannel = showFeishu || ids.slack_available || account.whatsapp_enabled || account.phone_enabled
    return <Block title={tr("聊天身份")} description={tr("关联的聊天身份用于识别你在不同渠道中的账号。")}>
      {showFeishu && <SettingRow inline label={feishuLabel} description={ids.feishu_open_id
        ? (isLark ? tr("Lark 账号已关联。你可以直接在 Lark 中联系 Stevin。") : tr("飞书账号已关联。你可以直接在飞书中联系 Stevin。"))
        : (isLark ? tr("在 Lark 中给 Stevin 发一条消息，即可关联账号。") : tr("在飞书中给 Stevin 发一条消息，即可关联账号。"))}>
        {ids.feishu_open_id ? <StatusBadge tone="ok">{tr("已关联")}</StatusBadge> : <StatusBadge tone="idle">{tr("未关联")}</StatusBadge>}
      </SettingRow>}
      {ids.slack_available && <SettingRow inline label="Slack">
        {ids.slack_linked ? <StatusBadge tone="ok">{tr("已关联")}</StatusBadge> : <>
          <StatusBadge tone="idle">{tr("未关联")}</StatusBadge>
          {/* Core's link flow: a form post that leaves for Slack and comes back to /account. */}
          <form method="post" action="/auth/sso/slack/link"><Button type="submit" variant="secondary" className={SETTING_BUTTON}>{tr("关联")}</Button></form>
        </>}
      </SettingRow>}
      {account.whatsapp_enabled && <WhatsAppRow />}
      {account.phone_enabled && <PhoneRow />}
      {!hasAnyChannel && <p className="py-3 text-sm text-muted-foreground">{tr("工作区尚未连接聊天渠道。")}</p>}
    </Block>
  }
  return null
}

// Core's self-service pairing: POST /api/account/pairing-code mints a code for the caller, who
// sends it to the company's WhatsApp number from the phone they want linked.
function WhatsAppRow() {
  const pair = useMutation({
    mutationFn: () => api<{ code: string; ttl_s: number }>("/api/account/pairing-code", { method: "POST" }),
    onError: (e) => toast.error(errorText(e)),
  })
  return <SettingRow inline label="WhatsApp" description={pair.data
    ? tr("用你的 WhatsApp 把这 6 位数字发给公司的 WhatsApp 号码。{0} 分钟内有效，只能使用一次。", [Math.max(1, Math.floor(pair.data.ttl_s / 60))])
    : tr("生成配对码，再用你的 WhatsApp 把它发给公司的 WhatsApp 号码。")}>
    {pair.data && <span className="font-mono text-xl tracking-widest tabular-nums">{pair.data.code}</span>}
    <Button variant="secondary" className={SETTING_BUTTON} disabled={pair.isPending} onClick={() => pair.mutate()}>{pair.data ? tr("重新生成") : tr("生成配对码")}</Button>
  </SettingRow>
}

type PhoneStatus = { bound: boolean; masked_phone: string | null; pending_challenge_id: string | null }
const PHONE_ERRORS: Record<string, string> = {
  phone_code_invalid: "验证码不正确。",
  phone_number_not_allowed: "这个号码不能绑定。",
  phone_binding_conflict: "这个号码已绑定到其他账号。",
  phone_rate_limited: "操作太频繁，请稍后再试。",
  phone_verification_in_progress: "验证码已发送，请稍后再试。",
  phone_challenge_invalid: "验证码已失效，请重新发送。",
  phone_challenge_finished: "验证码已失效，请重新发送。",
}
const phoneError = (e: unknown) => e instanceof ApiError && typeof e.detail === "string" && PHONE_ERRORS[e.detail] ? tr(PHONE_ERRORS[e.detail]) : tr("请求失败，请重试")

// Core's phone binding (routers/phone.py): start texts a code to the number, check redeems it.
function PhoneRow() {
  const queries = useQueryClient()
  const status = useQuery({ queryKey: ["account", "phone"], queryFn: () => api<PhoneStatus>("/api/account/phone") })
  const [phone, setPhone] = React.useState("")
  const [code, setCode] = React.useState("")
  const [challenge, setChallenge] = React.useState<string | null>(null)
  const [retype, setRetype] = React.useState(false)
  const refresh = () => queries.invalidateQueries({ queryKey: ["account", "phone"] })
  const start = useMutation({
    mutationFn: () => api<{ challenge_id: string }>("/api/account/phone/start", { method: "POST", body: { phone: phone.trim() } }),
    onSuccess: (r) => { setChallenge(r.challenge_id); setCode(""); setRetype(false) },
    onError: (e) => toast.error(phoneError(e)),
  })
  const pending = retype ? null : challenge ?? status.data?.pending_challenge_id ?? null
  const check = useMutation({
    mutationFn: () => api("/api/account/phone/check", { method: "POST", body: { challenge_id: pending, code: code.trim() } }),
    onSuccess: () => { setChallenge(null); setPhone(""); setCode(""); toast.success(tr("电话号码已绑定")); void refresh() },
    onError: (e) => toast.error(phoneError(e)),
  })
  const unbind = useMutation({
    mutationFn: () => api("/api/account/phone/unbind", { method: "POST", body: {} }),
    onSuccess: () => { setChallenge(null); toast.success(tr("已解绑")); void refresh() },
    onError: (e) => toast.error(phoneError(e)),
  })
  const s = status.data
  if (!s) return <SettingRowSkeleton />
  return <SettingRow inline label={tr("电话")} description={s.bound ? <span className="font-mono">{s.masked_phone}</span> : pending ? tr("输入短信里的验证码。") : tr("绑定后，用这个号码打进来时 Stevin 能认出你。")}>
    {s.bound ? <>
      <StatusBadge tone="ok">{tr("已关联")}</StatusBadge>
      <Button variant="secondary" className={SETTING_BUTTON} disabled={unbind.isPending} onClick={() => unbind.mutate()}>{tr("解绑")}</Button>
    </> : pending ? <>
      <Input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" placeholder={tr("验证码")} aria-label={tr("验证码")} className={cn(SETTING_INPUT, "w-28")} />
      <Button variant="secondary" className={SETTING_BUTTON} disabled={check.isPending || !/^[0-9]{4,10}$/.test(code.trim())} onClick={() => check.mutate()}>{tr("验证")}</Button>
      <Button variant="ghost" className={SETTING_GHOST_BUTTON} onClick={() => setRetype(true)}>{tr("换个号码")}</Button>
    </> : <>
      <Input value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" placeholder="+8613800000000" aria-label={tr("电话号码")} className={cn(SETTING_INPUT, "w-44")} />
      <Button variant="secondary" className={SETTING_BUTTON} disabled={start.isPending || !/^\+[1-9][0-9]{7,14}$/.test(phone.trim())} onClick={() => start.mutate()}>{tr("发送验证码")}</Button>
    </>}
  </SettingRow>
}

// Live's own address as a QR code: scanned, it opens 实时对话 on the phone, which signs in like
// any other device. Core gives the address (voice.live_url); the page draws the code.
// The browser's own answer for the microphone, kept current; 允许 asks for it and lets it go.
// The call's microphone: the browser's own list (named only once permission is given), the
// choice kept in this browser. A saved one that is unplugged shows, and is used, as the default.
function MicChoice() {
  const [devices, setDevices] = React.useState<MediaDeviceInfo[]>([])
  const [saved, setSaved] = React.useState(savedMic)
  React.useEffect(() => {
    const media = navigator.mediaDevices
    if (!media?.enumerateDevices) return
    const read = () => { void media.enumerateDevices().then(setDevices).catch(() => {}) }
    read()
    media.addEventListener("devicechange", read)
    // Permission given in the row below names the devices: read them again.
    let status: PermissionStatus | undefined
    navigator.permissions?.query({ name: "microphone" as PermissionName }).then((s) => { status = s; s.addEventListener("change", read) }).catch(() => {})
    return () => { media.removeEventListener("devicechange", read); status?.removeEventListener("change", read) }
  }, [])
  const options = [{ value: DEFAULT_MIC, label: tr("系统默认") }, ...micOptions(devices)]
  return (
    <SettingRow label={tr("麦克风")} description={tr("允许使用麦克风后才能看到设备名称。下次通话生效。")}>
      <MenuSelect value={pickMic(saved, devices)} onValueChange={(id) => { saveMic(id); setSaved(id); toast.success(tr("已保存")) }} label={tr("麦克风")} className={SETTING_CONTROL} options={options} />
    </SettingRow>
  )
}

function MicPermission() {
  const [state, setState] = React.useState<PermissionState | "unknown">("unknown")
  React.useEffect(() => {
    let status: PermissionStatus | undefined
    const on = () => { if (status) setState(status.state) }
    navigator.permissions?.query({ name: "microphone" as PermissionName }).then((s) => { status = s; on(); s.addEventListener("change", on) }).catch(() => {})
    return () => status?.removeEventListener("change", on)
  }, [])
  const ask = async () => {
    try { (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach((t) => t.stop()); setState("granted") }
    catch { setState("denied"); toast.error(tr("没能打开麦克风"), { description: tr("请在浏览器里允许使用麦克风") }) }
  }
  return (
    <SettingRow inline label={tr("麦克风权限")} description={state === "denied" ? tr("浏览器已拒绝；请在地址栏的网站设置里改为允许。") : tr("开始通话时浏览器会询问，也可以现在先允许。")}>
      {state === "granted" ? <StatusBadge tone="ok">{tr("已允许")}</StatusBadge> : state === "denied" ? <StatusBadge tone="bad">{tr("已拒绝")}</StatusBadge> : <>
        <StatusBadge tone="warn">{tr("未授权")}</StatusBadge><Button variant="secondary" className={SETTING_BUTTON} onClick={() => void ask()}>{tr("允许")}</Button>
      </>}
    </SettingRow>
  )
}

function LiveQr({ url }: { url: string }) {
  return (
    <Block title={tr("在手机上使用")} description={tr("用手机相机扫码打开，登录后即可通话。")}>
      <div className="flex items-center gap-4">
        <QRCodeSVG value={url} size={88} marginSize={2} className="shrink-0 rounded-lg border border-border bg-white" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-sm">{tr("实时对话")}</span>
          <span className="truncate text-xs text-muted-foreground">{url.replace(/^https?:\/\//, "")}</span>
        </div>
        <Button variant="secondary" className={cn(SETTING_BUTTON, "shrink-0")} onClick={() => { void navigator.clipboard?.writeText(url); toast.success(tr("已复制")) }}><Copy />{tr("复制链接")}</Button>
      </div>
    </Block>
  )
}
