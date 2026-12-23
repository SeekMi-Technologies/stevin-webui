import { useDraftGuard } from "@/components/draft-guard"
import { useUrlState } from "@/lib/url-state"
import { MenuSelect } from "@/components/menu-select"
import { byName, ListFilterSort, ListIcons, ListSearch, ListToolbar, useListQuery } from "@/components/list-toolbar"
import { LIST_SECTION_HEADER, LIST_SECTION_TOGGLE, ListTable, NameCell, OpenableTableRow, RowMenu, TablePager, usePageWithin, useServerPaged } from "@/components/page-table"
import { NoMatch, PageEmpty } from "@/components/list-states"
import { useEffect, useRef, useState } from "react"
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ChevronDown, ChevronRight, Copy, Fingerprint, KeyRound, Mail, MessageCircle, Phone, Plus, RefreshCw, Unlink, UserCheck, UserPlus, UserX, X, Eye, UserCog } from "lucide-react"
import { toast } from "@/lib/toast"

import { BrandIcon, BRAND_ICONS } from "@/components/brand-icon"
import feishuLogo from "@/assets/providers/feishu.png"
import slackLogo from "@/assets/providers/slack.png"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton, SkeletonGroup } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Collapsible, CollapsibleContent } from "@/components/ui/collapsible"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { stamp, whenExact } from "@/lib/time"
import { cn } from "@/lib/utils"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Input } from "@/components/ui/input"
import { people as seed } from "@/demo"
import { ROLE_LABEL, ROLES, type Role } from "@/lib/domain-labels"
import { api, errorText } from "@/lib/api"
import { integrationsListQuery } from "@/lib/customize-queries"
import { PEOPLE_PAGE_SIZE, type CorePerson, type Invited, type PeopleSection, type PeopleView } from "@/lib/people"
import { useSession } from "@/session"
import { lang, tr } from "@/i18n"
import { LoadError } from "@/components/list-states"
import { Panel, PanelRow } from "@/components/detail"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { StatusBadge } from "@/components/status"

// A live row also carries core's id (what every write addresses) and whether it is you.
type Person = (typeof seed)[number] & { section?: PeopleSection; id?: string; openId?: string | null; self?: boolean; verified?: boolean; created?: string; wa?: string[] }
// The chat channels core binds a person on (channels/: feishu, slack, whatsapp; phone for calls).
const CHANNEL_LABEL: Record<string, string> = { feishu: tr("飞书"), slack: "Slack", whatsapp: tr("WhatsApp"), phone: tr("电话") }
const CHANNEL_ORDER = ["feishu", "slack", "whatsapp", "phone"]
// Every channel's mark is drawn in the text's grey, not its brand's colours: the two that are
// pictures are used as the outline of a block of that grey.
const outlineOf = (src: string): React.CSSProperties => ({ maskImage: `url(${src})`, WebkitMaskImage: `url(${src})`, maskSize: "contain", WebkitMaskSize: "contain", maskRepeat: "no-repeat", WebkitMaskRepeat: "no-repeat", maskPosition: "center", WebkitMaskPosition: "center" })
const ChannelMark = ({ id }: { id: string }) =>
  id === "feishu" ? <span aria-hidden className="size-4 bg-current" style={outlineOf(feishuLogo)} />
  : id === "slack" ? <span aria-hidden className="size-4 bg-current" style={outlineOf(slackLogo)} />
  : id === "whatsapp" ? <BrandIcon icon={BRAND_ICONS.whatsapp} className="size-4" />
  : id === "phone" ? <Phone className="size-4" /> : <MessageCircle className="size-4" />
const WhatsAppIcon = ({ className }: { className?: string }) => <BrandIcon icon={BRAND_ICONS.whatsapp} className={className} />

// Core's row as the page draws it (core has no separate "invited": an account is active from the
// moment it is opened; `verified` tells whether anyone has signed in with its address yet).
// A Feishu sign-in without a mailbox is filed under `<open_id>@feishu.local`: an address nobody
// can write to, so the page shows none.
const PLACEHOLDER = /@feishu\.local$/i
function toPerson(p: CorePerson, ownId: string | null): Person {
  const account = p.account ?? "none"
  const linked = [
    ...(p.open_id ? [{ id: "feishu", account: p.open_id }] : []),
    ...p.identities.filter((i) => i.provider !== "feishu").map((i) => ({ id: i.provider, account: i.id })),
  ]
  // A bound WhatsApp number shows beside the other channels, so the menu's 解绑 has a visible subject.
  const channels = [...linked, ...(linked.some((c) => c.id === "whatsapp") ? [] : (p.wa ?? []).map((n) => ({ id: "whatsapp", account: n })))]
  return { id: p.id, openId: p.open_id, self: p.id === ownId, name: p.name, email: PLACEHOLDER.test(p.email ?? "") ? "" : p.email ?? "", dept: "", role: (p.owner ? "owner" : p.role) as Role, account, verified: p.email_verified, created: p.created, wa: p.wa, ids: channels.length, channels, section: p.section }
}
const ACCOUNT = { active: { tone: "ok", label: tr("已激活") }, disabled: { tone: "bad", label: tr("已停用|成员") }, none: { tone: "idle", label: tr("仅聊天") }, invited: { tone: "info", label: tr("已邀请") } } as const
// The demo's join dates, so the column reads as it will live: hours to months ago, by row.
const DEMO_JOINED = [400, 390, 380, 120, 95, 60, 0.05, 30, 21, 200, 9, 1.2, 0.002, 3, 150, 140, 130, 110, 100, 90, 80, 70, 50, 40, 20, 12, 6, 2, 0.5, 0.3]
const demoCreated = (i: number) => new Date(Date.now() - (DEMO_JOINED[i] ?? 100) * 86400000).toISOString()
// When they joined, to the minute: it is read in the member's own dialog, not down a column.
function Joined({ value }: { value: string }) {
  const d = stamp(value)
  if (!d) return <>—</>
  return <time dateTime={d.toISOString()} className="tabular-nums">{whenExact(value)}</time>
}
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const readFilterValues = (value: string, allowed: readonly string[]) =>
  value === "all" ? [] : [...new Set(value.split(",").filter((entry) => entry !== "all" && allowed.includes(entry)))]
const writeFilterValues = (values: string[], allowed: readonly string[]) =>
  [...new Set(values.filter((value) => allowed.includes(value)))].join(",") || "all"
type Invite = { key: number; email: string; role: Role }
let nextKey = 1
const blank = (): Invite => ({ key: nextKey++, email: "", role: "member" })
// Invite by email (a Panel, shadcn's Field, InputGroup, Button; the role is the console's MenuSelect,
// like the role column below): a head with 邀请 at its right, then one row per person — email
// with a mail icon, role — and 再添加一个 for another row (rows after the first can be removed).
// 邀请 checks each address and that it isn't a member already, then adds them to the list as
// 已邀请; a wrong one is marked in place and nothing is sent. It folds (shadcn's Collapsible,
// with the same ⌄ as MCP's tool groups) and starts folded, so the list comes first; 邀请 and
// the rows show once it is open.
// The invite form, opened by 邀请成员 at the toolbar's right and unfolding under it.
function InviteCard({ open, taken, onInvite, onClose }: { open: boolean; taken: () => Promise<string[]>; onInvite: (list: Invite[]) => void; onClose: () => void }) {
  const card = useRef<HTMLDivElement>(null)
  const [portalContainer] = useState<HTMLElement | null>(() => typeof document === "undefined" ? null : document.querySelector("main"))
  // Opening puts the caret in the first address, so Esc folds it straight away.
  useEffect(() => { if (open) card.current?.querySelector("input")?.focus() }, [open])
  const [rows, setRows] = useState<Invite[]>(() => [blank()])
  const [errors, setErrors] = useState<Record<number, string>>({})
  const set = (key: number, patch: Partial<Invite>) => {
    setRows((r) => r.map((x) => (x.key === key ? { ...x, ...patch } : x)))
    setErrors((e) => { const rest = { ...e }; delete rest[key]; return rest })
  }
  const composing = useRef(false)
  const splitIntoRows = (key: number, raw: string, role: Role, fromPaste = false) => {
    const hasExplicitDelim = /[,;，；\n]/.test(raw)
    const hasSpaceAfterEmail = /\S+@\S+\s/.test(raw)
    if (!fromPaste && !hasExplicitDelim && !hasSpaceAfterEmail) {
      set(key, { email: raw })
      return
    }
    if (fromPaste && !/[\s,;，；]/.test(raw)) {
      set(key, { email: raw })
      return
    }
    const splitRe = fromPaste || hasSpaceAfterEmail ? /[\s,;，；]+/ : /[,;，；\n]+/
    const trailRe = fromPaste || hasSpaceAfterEmail ? /[\s,;，；]+$/ : /[,;，；\n]+$/
    const trailingDelim = trailRe.test(raw)
    const parts = raw.split(splitRe).map((s) => s.trim()).filter(Boolean)
    if (!parts.length) {
      set(key, { email: "" })
      return
    }
    if (parts.length === 1 && !trailingDelim) {
      set(key, { email: parts[0] })
      return
    }
    const extra = parts.slice(1).map((email) => ({ ...blank(), email, role }))
    if (trailingDelim) extra.push({ ...blank(), email: "", role })
    const focusKey = extra[extra.length - 1]?.key
    setRows((all) => {
      const idx = all.findIndex((x) => x.key === key)
      if (idx < 0) return all
      return [...all.slice(0, idx), { ...all[idx], email: parts[0] }, ...extra, ...all.slice(idx + 1)]
    })
    setErrors((prev) => { const rest = { ...prev }; delete rest[key]; return rest })
    if (focusKey !== undefined) {
      requestAnimationFrame(() => document.getElementById(`invite-${focusKey}`)?.focus())
    }
  }
  const filled = rows.filter((r) => r.email.trim())
  // Addresses typed and not sent yet: leaving the page asks first.
  useDraftGuard(filled.length > 0)
  const checking = useRef(false)
  // Folding the card or leaving the page while the addresses are checked calls the batch off.
  const opening = useRef(0)
  useEffect(() => () => { opening.current += 1 }, [open])
  const invite = async () => {
    if (!filled.length) { toast.warning(tr("至少填写一个邮箱地址。")); return }
    if (checking.current) return
    checking.current = true
    const from = opening.current
    const members = new Set((await taken()).map((email) => email.toLowerCase()))
    checking.current = false
    if (from !== opening.current) return
    const seen = new Set<string>()
    const errs: Record<number, string> = {}
    for (const r of filled) {
      const e = r.email.trim().toLowerCase()
      if (!EMAIL.test(e)) errs[r.key] = tr("请输入有效的邮箱地址。")
      else if (members.has(e)) errs[r.key] = tr("此人已是工作区成员。")
      else if (seen.has(e)) errs[r.key] = tr("此邮箱已在邀请列表中。")
      seen.add(e)
    }
    setErrors(errs)
    if (Object.keys(errs).length) return
    onInvite(filled.map((r) => ({ ...r, email: r.email.trim() })))
    setRows([blank()])
  }
  return (
    <Collapsible open={open} className={open ? undefined : "hidden"}>
    <CollapsibleContent>
    {/* One pale block, as a trigger on the automation form: what it is for with 发送邀请 at its
        end, then one line per address (the fields carry no outline, so nothing is ruled). */}
    {/* Esc folds it (the rows stay as typed). A role menu is portalled out of the card, so its
        own Esc only closes the menu. */}
    <Panel ref={card} className="flex flex-col gap-3.5 p-4"
      onKeyDown={(e) => { if (e.key === "Escape" && !e.nativeEvent.isComposing && card.current?.contains(e.target as Node)) { e.stopPropagation(); onClose() } }}>
      <div className="flex flex-col gap-0.5">
        <span className="text-base font-semibold text-foreground">{tr("通过邮箱邀请新成员")}</span>
        <span className="text-xs text-muted-foreground">{tr("支持一次粘贴多个邮箱，自动按行拆分")}</span>
      </div>
      <ul className="flex flex-col gap-2">
        {rows.map((r) => (
          <li key={r.key} className="flex flex-col gap-2 sm:flex-row sm:items-start">
            <Field data-invalid={!!errors[r.key] || undefined} className="min-w-0 flex-1 gap-1">
              <FieldLabel htmlFor={`invite-${r.key}`} className="sr-only">{tr("邮箱地址")}</FieldLabel>
              <InputGroup className="rounded-lg border-transparent bg-secondary has-[[data-slot=input-group-control]:focus-visible]:border-info-border has-[[data-slot=input-group-control]:focus-visible]:bg-background has-[[data-slot=input-group-control]:focus-visible]:ring-0">
                <InputGroupAddon><Mail /></InputGroupAddon>
                <InputGroupInput id={`invite-${r.key}`} type="text" inputMode="email" autoComplete="off" spellCheck={false} placeholder="jane@example.com"
                  aria-invalid={!!errors[r.key] || undefined} value={r.email}
                  onCompositionStart={() => { composing.current = true }}
                  onCompositionEnd={(e) => { composing.current = false; splitIntoRows(r.key, e.currentTarget.value, r.role) }}
                  onChange={(e) => {
                    if (composing.current || (e.nativeEvent as InputEvent).isComposing) set(r.key, { email: e.target.value })
                    else splitIntoRows(r.key, e.target.value, r.role)
                  }}
                  onPaste={(e) => {
                    const text = e.clipboardData.getData("text")
                    if (!/[\s,;，；]/.test(text)) return
                    e.preventDefault()
                    const el = e.currentTarget
                    const merged = r.email.slice(0, el.selectionStart ?? r.email.length) + text + r.email.slice(el.selectionEnd ?? r.email.length)
                    splitIntoRows(r.key, merged, r.role, true)
                  }}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) void invite() }} />
                {rows.length > 1 && (
                  <InputGroupAddon align="inline-end">
                    <InputGroupButton size="icon-xs" aria-label={tr("移除这一行")} onClick={() => setRows((all) => all.filter((x) => x.key !== r.key))}><X /></InputGroupButton>
                  </InputGroupAddon>
                )}
              </InputGroup>
              {errors[r.key] && <FieldError>{errors[r.key]}</FieldError>}
            </Field>
            <Field className="sm:w-32 sm:shrink-0">
              <FieldLabel className="sr-only">{tr("角色")}</FieldLabel>
              <MenuSelect value={r.role} label={tr("角色")} className="w-full" portalContainer={portalContainer} onValueChange={(v) => set(r.key, { role: v as Role })}
                options={ROLES.filter((x) => x !== "owner").map((x) => ({ value: x, label: ROLE_LABEL[x] }))} />
            </Field>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <Button variant="outline" size="sm" onClick={() => setRows((r) => [...r, blank()])}>
          <Plus data-icon="inline-start" />{tr("再添加一个")}
        </Button>
        <div className="ml-auto flex items-center gap-1.5">
          <Button variant="ghost" size="sm" onClick={onClose}>{tr("取消")}</Button>
          <Button size="sm" disabled={!filled.length} onClick={() => void invite()}>
            {filled.length > 1 ? tr("发送 {0} 封邀请", [filled.length]) : tr("发送邀请")}
          </Button>
        </div>
      </div>
    </Panel>
    </CollapsibleContent>
    </Collapsible>
  )
}

type MemberAction = { label: string; icon: React.ComponentType<{ className?: string }>; primary?: boolean; destructive?: boolean; onSelect: () => void }
// One member, opened from their row: the facts the list leaves out, then what can be done.
function MemberDialog({ open, person: m, pending, withAccounts, actions, onRole, onClose }: {
  open: boolean; person: Person | undefined; pending: boolean; withAccounts: boolean; actions: MemberAction[]; onRole?: (next: Role) => void; onClose: () => void
}) {
  const channels = [...(m?.channels ?? [])].sort((a, b) => CHANNEL_ORDER.indexOf(a.id) - CHANNEL_ORDER.indexOf(b.id))
  const row = "min-h-11 justify-between gap-6 py-2"
  return (
    <Dialog open={open && !!m} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="gap-4 rounded-2xl p-5 sm:max-w-md">
        {m && <>
          <DialogHeader className="flex-row items-center gap-3">
            <Avatar size="lg">
              <AvatarFallback>{(pending ? m.email : m.name).slice(0, 1).toUpperCase()}</AvatarFallback>
            </Avatar>
            <div className="flex min-w-0 flex-col gap-0.5 pr-8">
              <DialogTitle className="flex min-w-0 items-center gap-1.5 leading-snug"><span className="truncate">{pending ? m.email : m.name}</span>{m.self && <Badge variant="outline">{tr("你")}</Badge>}</DialogTitle>
              <DialogDescription className="truncate text-xs">{pending ? tr("已邀请，尚未登录") : m.email || tr("没有邮箱")}</DialogDescription>
            </div>
          </DialogHeader>
          <Panel>
            <PanelRow className={row}>
              <span className="text-xs text-muted-foreground">{tr("角色")}</span>
              {onRole ? <MenuSelect id="member-role" size="sm" align="end" value={m.role} label={tr("{0} 的角色", [m.name])} className="-mr-2 h-7! rounded-lg border-transparent bg-transparent py-0 px-2.5 font-normal text-foreground hover:bg-foreground/10 data-[state=open]:bg-foreground/10" onValueChange={(v) => onRole(v as Role)}
                options={ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r], disabled: r === "owner" }))} /> : <span>{ROLE_LABEL[m.role]}</span>}
            </PanelRow>
            {withAccounts && !pending && <PanelRow className={row}>
              <span className="text-xs text-muted-foreground">{tr("控制台账号")}</span>
              <StatusBadge tone={ACCOUNT[m.account].tone}>{ACCOUNT[m.account].label}</StatusBadge>
            </PanelRow>}
            {withAccounts && m.created && <PanelRow className={row}>
              <span className="text-xs text-muted-foreground">{pending ? tr("邀请时间") : tr("加入时间")}</span>
              <Joined value={m.created} />
            </PanelRow>}
            {m.email && <PanelRow className={row}>
              <span className="shrink-0 text-xs text-muted-foreground">{tr("邮箱")}</span>
              <span className="flex min-w-0 items-center gap-1">
                <span className="truncate" title={m.email}>{m.email}</span>
                <Button variant="ghost" size="icon-sm" className="-mr-1.5 shrink-0 text-muted-foreground hover:text-foreground" aria-label={tr("复制邮箱")} onClick={() => { void navigator.clipboard?.writeText(m.email); toast.success(tr("已复制")) }}><Copy /></Button>
              </span>
            </PanelRow>}
            {m.dept && <PanelRow className={row}>
              <span className="text-xs text-muted-foreground">{tr("部门")}</span>
              <span className="truncate">{m.dept}</span>
            </PanelRow>}
            {channels.length ? channels.map(({ id, account }) => {
              const label = CHANNEL_LABEL[id] ?? id
              return (
                <PanelRow key={`${id}-${account}`} className={row}>
                  <span className="shrink-0 text-xs text-muted-foreground">{label}</span>
                  <span className="flex min-w-0 items-center gap-1">
                    <span className="truncate tabular-nums" title={account}>{id === "slack" ? tr("已绑定") : account}</span>
                    <Button variant="ghost" size="icon-sm" className="-mr-1.5 shrink-0 text-muted-foreground hover:text-foreground" aria-label={tr("复制 {0} ID", [label])} onClick={() => { void navigator.clipboard?.writeText(account); toast.success(tr("已复制")) }}><Copy /></Button>
                  </span>
                </PanelRow>
              )
            }) : <PanelRow className={row}>
              <span className="text-xs text-muted-foreground">{tr("已绑定渠道")}</span>
              <span className="text-muted-foreground">{tr("未绑定")}</span>
            </PanelRow>}
          </Panel>
          {actions.length > 0 && <DialogFooter className="flex-row flex-wrap sm:justify-start">
            {actions.map((a) => (
              <Button key={a.label} variant={a.destructive ? "destructive" : a.primary ? "default" : "secondary"} size="sm" className={cn(a.destructive && "sm:ml-auto")} onClick={() => { onClose(); a.onSelect() }}>
                <a.icon data-icon="inline-start" />{a.label}
              </Button>
            ))}
          </DialogFooter>}
        </>}
      </DialogContent>
    </Dialog>
  )
}

function ChannelIdentities({ person }: { person: Person }) {
  const channels = [...(person.channels ?? [])].sort((a, b) => CHANNEL_ORDER.indexOf(a.id) - CHANNEL_ORDER.indexOf(b.id))
  if (!channels.length) return <span className="text-sm text-muted-foreground/50" aria-label={tr("未绑定")}>—</span>
  return (
    <div className="flex items-center justify-center gap-2">
      {channels.map(({ id, account }) => {
        const label = CHANNEL_LABEL[id] ?? id
        return (
          <Tooltip key={`${id}-${account}`}>
            <TooltipTrigger asChild>
              <span role="img" tabIndex={0} aria-label={tr("{0}：{1}", [label, account])} className="inline-flex size-5 items-center justify-center text-muted-foreground">
                <ChannelMark id={id} />
              </span>
            </TooltipTrigger>
            <TooltipContent className="flex flex-col gap-0.5"><span className="font-medium">{label} · {tr("已绑定")}</span>{id !== "slack" && <span>{account}</span>}</TooltipContent>
          </Tooltip>
        )
      })}
    </div>
  )
}

function MemberSkeleton() {
  return (
    <SkeletonGroup aria-label={tr("加载中")} className="flex flex-col">
      <div className={LIST_SECTION_HEADER}><Skeleton className="h-3.5 w-16" /><Skeleton className="h-3 w-3" /></div>
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="-mx-2 flex h-[60px] items-center px-2 sm:pr-0">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Skeleton className="size-8 shrink-0 rounded-full" />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <Skeleton className="h-3.5 w-32 max-w-full" />
              <Skeleton className="h-3 w-48 max-w-full" />
            </div>
          </div>
          <div className="hidden w-24 shrink-0 justify-center sm:flex"><Skeleton className="h-3.5 w-10" /></div>
          <div className="hidden w-28 shrink-0 justify-center md:flex"><Skeleton className="h-3.5 w-8" /></div>
          <div className="flex w-12 shrink-0 justify-end sm:justify-center"><Skeleton className="mx-2 h-3.5 w-4 shrink-0" /></div>
        </div>
      ))}
    </SkeletonGroup>
  )
}

export function PeoplePage() {
  // A first login: the workspace has only you, its owner.
  const { live } = useSession()
  const queries = useQueryClient()
  const [roleParam, setRoleParam] = useUrlState("role", "all")
  const [channelParam, setChannelParam] = useUrlState("channel", "all")
  const CHANNEL_FILTERS = [{ value: "linked", label: tr("已绑定") }, { value: "unlinked", label: tr("未绑定") }]
  const role = readFilterValues(roleParam, ROLES)
  const chan = readFilterValues(channelParam, ["linked", "unlinked"])
  const roleKey = role.join(",")
  const channelKey = chan.join(",")
  const setRole = (values: string[]) => setRoleParam(writeFilterValues(values, ROLES))
  const setChan = (values: string[]) => setChannelParam(writeFilterValues(values, ["linked", "unlinked"]))
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const rawRole = params.get("role") ?? ""
    const rawChannel = params.get("channel") ?? ""
    if (rawRole !== roleKey) setRoleParam(roleKey || "all")
    if (rawChannel !== channelKey) setChannelParam(channelKey || "all")
  }, [channelKey, roleKey, setChannelParam, setRoleParam])
  // Default order: owner, admins, members, guests, each by name; the sort menu offers names too.
  // You are the first row in every order, then the invitations that are still out.
  const SORTS = [
    { value: "role", label: tr("按角色"), compare: (a: Person, b: Person) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role) || a.name.localeCompare(b.name, "zh-Hans-CN") },
    // Live, core orders the page: by role or by name, within the list's sections.
    ...byName((p: Person) => p.name).filter((o) => !live || o.value === "name"),
  ]
  const tools = useListQuery(SORTS)
  const filterKey = `${roleKey}|${channelKey}|${tools.key}`
  const pager = useServerPaged(live ? filterKey : "", PEOPLE_PAGE_SIZE)
  const ask = new URLSearchParams({ limit: String(pager.size), page: String(pager.page), sort: tools.sort === "name" ? "name" : "role" })
  if (tools.term) ask.set("q", tools.term)
  if (roleKey) ask.set("role", roleKey)
  if (channelKey) ask.set("channel", channelKey)
  const view = useQuery({
    queryKey: ["people", "list", ask.toString()],
    queryFn: () => api<PeopleView>(`/api/people?${ask}`),
    enabled: live,
    placeholderData: keepPreviousData,
  })
  usePageWithin(pager.page, !live || view.isPlaceholderData ? undefined : view.data?.total, pager.size, pager.setPage)
  const integrationsQuery = useQuery({ ...integrationsListQuery(lang), enabled: live })
  const integrations = integrationsQuery.data?.integrations
  const hasFeishu = !!integrations?.some((p) => p.id === "feishu" && p.connected)
  const hasLark = !!integrations?.some((p) => p.id === "lark" && p.connected)
  const hasFeishuOrLark = integrations ? (hasFeishu || hasLark) : true
  const hasSlack = !!integrations?.some((p) => p.id === "slack" && p.connected)
  const showSync = live && !!view.data?.can_sync && hasFeishuOrLark
  const showClaim = live && !!view.data?.can_claim && hasFeishuOrLark
  const disableDescription = !live
    ? tr("立即退出控制台，飞书里仍可与 Stevin 对话；随时可再启用。")
    : !integrations
      ? tr("立即退出控制台；随时可再启用。")
      : hasLark && !hasFeishu
        ? hasSlack
          ? tr("此成员将立即退出控制台。Stevin 将忽略此成员在 Slack 中的消息。此成员仍可在 Lark 中与 Stevin 对话。你可以随时重新启用此账号。")
          : tr("此成员将立即退出控制台，仍可在 Lark 中与 Stevin 对话。你可以随时重新启用此账号。")
        : hasFeishu && hasSlack
          ? tr("立即退出控制台；在 Slack 中发消息会被忽略，飞书里仍可与 Stevin 对话；随时可再启用。")
          : hasSlack
            ? tr("立即退出控制台，在 Slack 中发消息也会被忽略；随时可再启用。")
            : hasFeishu
              ? tr("立即退出控制台，飞书里仍可与 Stevin 对话；随时可再启用。")
              : tr("立即退出控制台；随时可再启用。")
  const [inviting, setInviting] = useState(false)
  const inviteButton = useRef<HTMLButtonElement>(null)
  const [demoItems, setItems] = useState<Person[]>(() => seed.map((p, i) => ({ ...p, created: demoCreated(i), self: p.role === "owner" })))
  const items: Person[] = live ? (view.data?.people.map((p) => toPerson(p, view.data!.own_id)) ?? []) : demoItems
  // What this viewer may do: everything in the demo; live, what core says.
  const canEdit = !live || !!view.data?.can_edit
  const withAccounts = !live || !!view.data?.with_accounts
  const [opening, setOpening] = useState<Person | null>(null)
  const [whatsApp, setWhatsApp] = useState<{ person: Person; act: "pair" | "unbind" } | null>(null)
  const [openEmail, setOpenEmail] = useState("")
  const write = useMutation({
    mutationFn: ({ path, method = "POST", body }: { path: string; method?: "POST" | "PUT" | "DELETE"; body?: unknown; done?: string; detail?: string }) => api<Record<string, unknown>>(path, { method, body }),
    onSuccess: (result, { done, detail }) => {
      if (result && result.email_sent === false) {
        const description = detail
          ? tr("{0} 可使用邮箱验证码登录。", [detail])
          : tr("对方可使用邮箱验证码登录。")
        toast.warning(tr("邀请已保存，邮件发送失败。"), { description })
      }
      // A pairing code is DM'd, never shown here: say who got it (core's delivered / owner_notified).
      else if (result && "owner_notified" in result) {
        if (result.delivered) toast.success(tr("配对码已通过飞书发给本人"), { description: detail })
        else toast.warning(tr("本人没有收到，配对码只发给了所有者"), { description: detail })
      }
      else if (done) toast.success(done, { description: detail })
    },
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["people"] }),
  })
  const sync = useMutation({
    mutationFn: () => api<{ synced: number }>("/api/people/sync", { method: "POST" }),
    onSuccess: (r) => toast.success(tr("已同步通讯录（{0} 人）", [r.synced])),
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["people"] }),
  })
  const [disabling, setDisabling] = useState<Person | null>(null)
  // A new role is asked about first, from ⋯ and from the member dialog alike.
  const [roling, setRoling] = useState<{ person: Person; next: Role } | null>(null)
  // Its menu or select has closed by now, so focus goes back to the control it came from.
  const roleOpener = useRef<HTMLElement | null>(null)
  const askRole = (p: Person, next: Role, from: "row" | "dialog") => {
    if (next === p.role) return
    roleOpener.current = from === "dialog"
      ? document.getElementById("member-role")
      : document.querySelector<HTMLElement>(`[data-member-menu="${CSS.escape(String(keyOf(p)))}"] button`)
    setRoling({ person: p, next })
  }
  const [revoking, setRevoking] = useState<Person | null>(null)
  // Core refuses a role for a person without an account (409, "open one first").
  const canSetRole = (p: Person) => canEdit && p.role !== "owner" && !p.self && !(live && p.account === "none")
  // Invited but never signed in. Core has no such state, and `verified` alone is not it: a Feishu
  // or password sign-in never verifies the address. So live it is an account that has a mailbox,
  // unverified, and no channel bound: someone the workspace knows only by the address it wrote to.
  // (demo: 已邀请.) They lead the list, in whatever order, and count like everyone else.
  const PENDING = (p: Person) => p.section ? p.section === "invited" : live ? p.account === "active" && p.verified === false && !p.self && !!p.email && !p.openId && p.ids === 0 : p.account === "invited"
  const filtersLoading = live && !view.data
  const facets = view.data?.facets
  // Anyone at all in the workspace, whatever is chosen or searched for now.
  const anyone = live ? (view.data?.counts.all ?? 0) > 0 : items.length > 0
  const roleOptions = ROLES.map((r) => ({
    value: r,
    label: ROLE_LABEL[r],
    ...(!filtersLoading ? { count: live ? facets?.roles[r] ?? 0 : items.filter((p) => p.role === r).length } : {}),
  }))
  const channelOptions = CHANNEL_FILTERS.map((option) => ({
    ...option,
    ...(!filtersLoading ? {
      count: live ? facets?.channels[option.value as "linked" | "unlinked"] ?? 0 : items.filter((p) => option.value === "linked" ? (p.channels?.length ?? 0) > 0 : (p.channels?.length ?? 0) === 0).length,
    } : {}),
  }))
  const sample = () => {
    const found = items.filter(
      (p) =>
        (!role.length || role.includes(p.role)) &&
        (!chan.length || chan.some((value) => value === "linked" ? (p.channels?.length ?? 0) > 0 : (p.channels?.length ?? 0) === 0)) &&
        (!needle || `${p.name} ${p.email} ${p.dept}`.toLowerCase().includes(needle))
    )
    const compare = SORTS.find((o) => o.value === tools.sort)?.compare
    return [...found].sort((a, b) => Number(!!b.self) - Number(!!a.self) || Number(PENDING(b)) - Number(PENDING(a)) || (compare?.(a, b) ?? 0))
  }
  const needle = tools.q.trim().toLowerCase()
  // Live, the page is core's: filtered, searched and ordered there, sections in order.
  const rows = live ? items : sample()
  const paged = pager.of(live ? view.data?.total : undefined, rows.length)
  const filterActive = role.length > 0 || chan.length > 0
  const clearMemberFilters = () => { setRole([]); setChan([]) }
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(live ? {} : { disabled: true })
  const [expandedAll, setExpandedAll] = useState<Record<string, boolean>>({})
  const toggleSection = (id: string) => setCollapsed((prev) => ({ ...prev, [id]: !prev[id] }))
  const toggleShowAll = (id: string) => setExpandedAll((prev) => ({ ...prev, [id]: !prev[id] }))
  const searching = tools.q.trim().length > 0 || filterActive
  const SECTION_TITLE: Record<PeopleSection, string> = {
    invited: ACCOUNT.invited.label, active: ACCOUNT.active.label, none: ACCOUNT.none.label,
    disabled: ACCOUNT.disabled.label, all: tr("成员"),
  }
  type Section = { id: string; title: string; rows: Person[]; limit: number; count: number }
  // A page's rows arrive section by section; a section's count is of every page, not this one.
  // Below people:accounts core sends no section (it would reveal account state): such rows are "all".
  const liveSections = (): Section[] => (Object.keys(SECTION_TITLE) as PeopleSection[])
    .map((id) => ({ id, title: SECTION_TITLE[id], rows: rows.filter((p) => (p.section ?? "all") === id), limit: Infinity, count: facets?.sections[id] ?? 0 }))
    .filter((s) => s.rows.length > 0)
  const sampleSections = (): Section[] => (withAccounts
    ? ([
        { id: "invited", title: ACCOUNT.invited.label, rows: rows.filter((p) => PENDING(p)), limit: 5 },
        { id: "active", title: ACCOUNT.active.label, rows: rows.filter((p) => !PENDING(p) && p.account === "active"), limit: 8 },
        { id: "none", title: ACCOUNT.none.label, rows: rows.filter((p) => !PENDING(p) && p.account === "none"), limit: 8 },
        { id: "disabled", title: ACCOUNT.disabled.label, rows: rows.filter((p) => !PENDING(p) && p.account === "disabled"), limit: 8 },
      ]).filter((s) => s.rows.length > 0)
    : [{ id: "all", title: tr("成员"), rows, limit: 10 }]).map((s) => ({ ...s, count: s.rows.length }))
  const sections = live ? liveSections() : sampleSections()
  const clearNoMatch = () => { clearMemberFilters(); tools.setQ("") }
  const update = (email: string, patch: Partial<Person>) => setItems((all) => all.map((p) => (p.email === email ? { ...p, ...patch } : p)))
  const setRoleOf = (p: Person, next: Role) => {
    if (live) { write.mutate({ path: `/api/people/${p.id}/role`, method: "PUT", body: { role: next }, done: tr("{0} 的角色已改为{1}", [p.name, ROLE_LABEL[next]]) }); return }
    update(p.email, { role: next }); toast.success(tr("{0} 的角色已改为{1}", [p.name, ROLE_LABEL[next]]))
  }
  const setStatusOf = (p: Person, next: "active" | "disabled") => {
    if (live) { write.mutate({ path: `/api/people/${p.id}/status`, method: "PUT", body: { status: next }, done: next === "active" ? tr("已启用 {0}", [p.name]) : tr("已停用 {0}", [p.name]) }); return }
    update(p.email, { account: next }); if (next === "disabled") toast.success(tr("已停用 {0}", [p.name]))
  }

  // A member's dialog: who they are (role, account, when they joined, the channels they are bound
  // on) and what this viewer may do with them. The list itself keeps the role and the channels.
  const keyOf = (p: Person) => p.id ?? p.email
  // Who the member dialog shows, and whether it is open: the person stays drawn while it closes.
  const [viewing, setViewing] = useState<string | null>(null)
  const [viewOpen, setViewOpen] = useState(false)
  const openMember = (p: Person) => { setViewing(keyOf(p)); setViewOpen(true) }
  const viewed = viewing === null ? undefined : items.find((p) => keyOf(p) === viewing)
  // ⋯ keeps every action the dialog has, under 查看详情: the role as a submenu, then the account's.
  const more = (p: Person) => {
    const acts = actionsOf(p)
    return <div data-member-menu={keyOf(p)} className="contents"><RowMenu items={[
      { label: tr("查看详情"), icon: Eye, onSelect: () => openMember(p) },
      ...(p.email ? [{ label: tr("复制邮箱"), icon: Copy, onSelect: () => { void navigator.clipboard?.writeText(p.email); toast.success(tr("已复制")) } }] : []),
      ...(canSetRole(p) && !PENDING(p) ? ["separator" as const, { label: tr("修改角色"), icon: UserCog, sub: { value: p.role, options: ROLES.filter((r) => r !== "owner").map((r) => ({ value: r, label: ROLE_LABEL[r] })), onValueChange: (v: string) => askRole(p, v as Role, "row") } }] : []),
      ...(acts.length ? ["separator" as const, ...acts] : []),
    ]} /></div>
  }
  const actionsOf = (p: Person): MemberAction[] => {
    if (PENDING(p)) return canEdit ? [
      { label: tr("重新发送邀请"), icon: Mail, onSelect: () => live
        ? write.mutate({ path: `/api/people/${p.id}/invite/resend`, done: tr("已重新发送邀请"), detail: p.email })
        : toast.success(tr("已重新发送邀请"), { description: p.email }) },
      { label: tr("撤销邀请"), icon: X, destructive: true, onSelect: () => setRevoking(p) },
    ] : []
    if (!live) return p.account === "none"
      ? [{ label: tr("开通账号"), icon: UserPlus, onSelect: () => { update(p.email, { account: "active" }); toast.success(tr("已通过飞书向 {0} 发送临时密码", [p.email])) } }]
      : [
          { label: tr("重发密码"), icon: KeyRound, onSelect: () => toast.success(tr("已重发密码")) },
          ...(p.account === "active"
            ? p.role === "owner" ? [] : [{ label: tr("停用"), icon: UserX, destructive: true, onSelect: () => setDisabling(p) }]
            : [{ label: tr("启用"), icon: UserCheck, onSelect: () => update(p.email, { account: "active" }) }]),
        ]
    // A record this viewer may claim as their own offers only that.
    if (showClaim && p.openId && p.account === "none") return [{ label: tr("这是我"), icon: Fingerprint, onSelect: () => write.mutate({ path: `/api/people/${p.id}/claim`, done: tr("已关联你的飞书身份") }) }]
    return [
      // WhatsApp, where core says this viewer may (people:whatsapp and the channel on):
      // a bound number is unbound before a new code can be sent.
      ...(view.data?.can_wa ? (p.wa?.length
        ? [{ label: tr("解绑 WhatsApp"), icon: Unlink, destructive: true, onSelect: () => setWhatsApp({ person: p, act: "unbind" }) }]
        : p.account !== "disabled" ? [{ label: tr("绑定 WhatsApp"), icon: WhatsAppIcon, onSelect: () => setWhatsApp({ person: p, act: "pair" }) }] : []) : []),
      ...(canEdit && !p.self && p.role !== "owner" ? (
        p.account === "none"
          ? [{ label: tr("开通账号"), icon: UserPlus, primary: true, onSelect: () => { setOpenEmail(p.email); setOpening(p) } }]
          : p.account === "disabled"
          ? [{ label: tr("启用"), icon: UserCheck, onSelect: () => setStatusOf(p, "active") }]
          : [
              { label: tr("重发登录链接"), icon: Mail, onSelect: () => write.mutate({ path: `/api/people/${p.id}/invite/resend`, done: tr("已重新发送邀请"), detail: p.email }) },
              ...(p.verified === false ? [{ label: tr("修改邀请邮箱"), icon: KeyRound, onSelect: () => { setOpenEmail(p.email); setOpening(p) } }] : []),
              { label: tr("停用"), icon: UserX, destructive: true, onSelect: () => setDisabling(p) },
            ]
      ) : []),
    ]
  }

  // The list holds one page of members, so a batch is checked against the whole roster. Without an
  // answer it goes by the page shown; core refuses a duplicate either way.
  const takenEmails = async () => {
    const shown = items.map((m) => m.email)
    if (!live) return shown
    try {
      const all = await queries.fetchQuery({ queryKey: ["people", "emails"], queryFn: () => api<PeopleView>("/api/people") })
      return all.people.flatMap((person) => person.email ? [person.email] : [])
    } catch { return shown }
  }
  const invite = (list: Invite[]) => {
    if (live) {
      // One request per address; core mails each its own sign-in link.
      void Promise.allSettled(list.map((x) => api<Invited>("/api/people/invite", { method: "POST", body: { email: x.email, role: x.role } }))).then((results) => {
        const failed = results.flatMap((r, i) => r.status === "rejected" ? [`${list[i].email}：${errorText(r.reason)}`] : [])
        // Saved but not mailed: the account exists, the person signs in with a code instead.
        const unsent = results.flatMap((r, i) => r.status === "fulfilled" && r.value.email_sent === false ? [list[i].email] : [])
        const sent = results.length - failed.length - unsent.length
        if (sent) toast.success(tr("已发出 {0} 封邀请", [sent]))
        if (unsent.length) toast.warning(tr("邀请已保存，邮件发送失败。"), { description: tr("{0} 可使用邮箱验证码登录。", [unsent.join("、")]) })
        if (failed.length) toast.error(tr("有 {0} 个邀请没有成功", [failed.length]), { description: failed.join("、") })
        void queries.invalidateQueries({ queryKey: ["people"] })
      })
      clearMemberFilters()
      return
    }
    setItems((all) => [...list.map((x) => ({ name: x.email.split("@")[0], email: x.email, dept: "", role: x.role, account: "invited" as const, ids: 0, created: new Date().toISOString() })), ...all])
    clearMemberFilters()
    toast.success(tr("已发出 {0} 封邀请", [list.length]), { description: list.map((x) => x.email).join("、") })
  }

  return (
    <div className="flex flex-col gap-4">
      {((live && !view.data) || anyone || showSync) && (
        <ListToolbar loading={live && !view.data}>
          <ListIcons>
            {((live && !view.data) || anyone) && <>
              <ListSearch value={tools.q} onChange={tools.setQ} label={tr("搜索成员")} />
              <ListFilterSort
                sort={{ label: tr("排序|成员列表"), value: tools.sort, options: SORTS, onValueChange: tools.setSort }}
                menus={[
                  {
                    label: tr("角色"),
                    values: role,
                    options: roleOptions,
                    onValuesChange: setRole,
                    isDefault: role.length === 0,
                  },
                  {
                    label: tr("已绑定渠道"),
                    values: chan,
                    options: channelOptions,
                    onValuesChange: setChan,
                    isDefault: chan.length === 0,
                  },
                ]}
                onClear={clearMemberFilters}
              />
            </>}
            {/* 同步通讯录 is one of the list's icons, spaced as they are. */}
            {showSync && <Tooltip>
              <TooltipTrigger asChild><Button variant="ghost" size="icon" aria-label={tr("同步通讯录")} disabled={sync.isPending} onClick={() => sync.mutate()}>{sync.isPending ? <Spinner aria-hidden="true" /> : <RefreshCw />}</Button></TooltipTrigger>
              <TooltipContent>{tr("同步通讯录")}</TooltipContent>
            </Tooltip>}
          </ListIcons>
          {/* 邀请成员 sits after the list's icons; the form unfolds under the toolbar. */}
          {canEdit && ((live && !view.data) || anyone) && <Button ref={inviteButton} aria-label={tr("邀请成员")} aria-expanded={inviting} onClick={() => setInviting((v) => !v)} className="group/inv aria-expanded:bg-primary aria-expanded:text-primary-foreground">
            <Plus data-icon="inline-start" className="max-sm:m-0" /><span className="max-sm:hidden">{tr("邀请|成员")}</span><ChevronDown data-icon="inline-end" className="transition-transform group-aria-expanded/inv:rotate-180 max-sm:hidden" />
          </Button>}
        </ListToolbar>
      )}
      <InviteCard open={inviting} taken={takenEmails} onInvite={(list) => { invite(list); setInviting(false) }} onClose={() => { setInviting(false); inviteButton.current?.focus() }} />
      {filterActive && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {role.map((r) => (
            <Badge key={`role-${r}`} variant="secondary" className="gap-1 pr-1 font-normal">
              <span>{tr("角色")} · {ROLE_LABEL[r as Role]}</span>
              <button type="button" aria-label={tr("移除筛选")} className="rounded-sm p-0.5 text-muted-foreground hover:bg-background/60 hover:text-foreground" onClick={() => setRole(role.filter((x) => x !== r))}><X className="size-3" /></button>
            </Badge>
          ))}
          {chan.map((c) => (
            <Badge key={`chan-${c}`} variant="secondary" className="gap-1 pr-1 font-normal">
              <span>{tr("已绑定渠道")} · {c === "linked" ? tr("已绑定") : tr("未绑定")}</span>
              <button type="button" aria-label={tr("移除筛选")} className="rounded-sm p-0.5 text-muted-foreground hover:bg-background/60 hover:text-foreground" onClick={() => setChan(chan.filter((x) => x !== c))}><X className="size-3" /></button>
            </Badge>
          ))}
          <Button variant="ghost" size="sm" className="h-6 px-2 text-xs text-muted-foreground hover:text-foreground" onClick={clearMemberFilters}>{tr("清除筛选")}</Button>
        </div>
      )}
      {showClaim && (
        <Alert>
          <Fingerprint />
          <AlertTitle>{tr("你的账号还没有关联飞书身份")}</AlertTitle>
          <AlertDescription>{tr("在列表里找到你自己，在行菜单里选「这是我」。之后 Stevin 才能在飞书里联系到你。")}</AlertDescription>
        </Alert>
      )}
      {live && view.error && !view.data ? (
        <LoadError title={tr("成员列表加载失败")} error={view.error} retry={() => void view.refetch()} />
      ) : live && !view.data ? <MemberSkeleton /> : rows.length ? (
          <div className="flex flex-col gap-4">
          <div className="flex flex-col">
            {sections.map((sec, secIdx) => {
              const isCollapsed = !searching && !!collapsed[sec.id]
              const showAll = searching || !!expandedAll[sec.id]
              const visibleRows = showAll ? sec.rows : sec.rows.slice(0, sec.limit)
              const isLast = secIdx === sections.length - 1
              return (
                <section key={sec.id} className={cn("min-w-0", !isCollapsed && !isLast && "pb-5")}>
                  <header className={cn(LIST_SECTION_HEADER, isCollapsed && "mb-0", isCollapsed && !isLast && "border-b")}>
                    <Button
                      variant="ghost"
                      aria-expanded={!isCollapsed}
                      onClick={() => toggleSection(sec.id)}
                      className={LIST_SECTION_TOGGLE}
                    >
                      <span>{sec.title}</span>
                      <span className="text-xs font-normal tabular-nums text-muted-foreground">{sec.count}</span>
                      <ChevronRight aria-hidden="true" className={cn("size-4 shrink-0 text-muted-foreground transition-transform", !isCollapsed && "rotate-90")} />
                    </Button>
                    {!isCollapsed && !searching && sec.rows.length > sec.limit && (
                      <Button variant="ghost" size="sm" className="ml-auto" onClick={() => toggleShowAll(sec.id)}>
                        {showAll ? tr("收起") : tr("显示全部 {0} 个", [sec.rows.length])}
                      </Button>
                    )}
                  </header>
                  {!isCollapsed && (
                      <ListTable bare>
                        <TableHeader>
                          <TableRow className="hover:bg-transparent">
                            <TableHead>{tr("成员")}</TableHead>
                            <TableHead className="hidden w-24 text-center sm:table-cell">{tr("角色")}</TableHead>
                            <TableHead className="hidden w-28 text-center md:table-cell">{tr("已绑定渠道")}</TableHead>
                            <TableHead className="w-12"><span className="sr-only">{tr("操作")}</span></TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {visibleRows.map((p) => PENDING(p) ? (
                            <OpenableTableRow key={`invite-${p.id ?? p.email}`} className="group/row" onOpen={() => openMember(p)}>
                              <TableCell className="max-w-0">
                                <NameCell media={<Avatar><AvatarFallback>{p.email.slice(0, 1).toUpperCase()}</AvatarFallback></Avatar>}
                                  title={p.email} subTitle={p.email} sub={tr("已邀请，尚未登录")} />
                              </TableCell>
                              <TableCell className="hidden text-center sm:table-cell"><span className="text-sm">{ROLE_LABEL[p.role]}</span></TableCell>
                              <TableCell className="hidden text-center md:table-cell"><ChannelIdentities person={p} /></TableCell>
                              <TableCell>{more(p)}</TableCell>
                            </OpenableTableRow>
                          ) : (
                            <OpenableTableRow key={p.id ?? p.email} className="group/row" onOpen={() => openMember(p)}>
                              <TableCell className="max-w-0">
                                <NameCell
                                  media={<Avatar><AvatarFallback>{p.name.slice(0, 1).toUpperCase()}</AvatarFallback></Avatar>}
                                  title={<span className={cn(p.account === "disabled" && "text-muted-foreground")}>{p.name}</span>}
                                  badge={<>{p.role === "owner" && <Badge variant="secondary" className="sm:hidden">{tr("所有者")}</Badge>}{p.self && <Badge variant="outline">{tr("你")}</Badge>}</>}
                                  sub={p.email || undefined} subTitle={p.email || undefined} />
                              </TableCell>
                              <TableCell className="hidden text-center sm:table-cell">
                                <span className={cn("text-sm", p.account === "disabled" && "text-muted-foreground")}>{ROLE_LABEL[p.role]}</span>
                              </TableCell>
                              <TableCell className="hidden text-center md:table-cell"><ChannelIdentities person={p} /></TableCell>
                              <TableCell>{more(p)}</TableCell>
                            </OpenableTableRow>
                          ))}
                        </TableBody>
                      </ListTable>
                  )}
                </section>
              )
            })}
          </div>
          {live && <TablePager paged={paged} />}
          </div>
        ) : tools.searching || filterActive ? (
          <NoMatch className="flex flex-col items-center gap-3">
            <span>{tools.searching ? tr("没有与「{0}」匹配的成员", [tools.q.trim()]) : tr("没有符合筛选条件的成员")}</span>
            <Button variant="secondary" size="sm" onClick={clearNoMatch}>{tr("清除筛选")}</Button>
          </NoMatch>
        ) : (
          <PageEmpty title={tr("还没有成员")}
            description={canEdit ? tr("邀请成员加入工作区。") : tr("成员加入后会显示在这里。")}>
            {canEdit && <Button variant="secondary" onClick={() => setInviting(true)}><UserPlus data-icon="inline-start" />{tr("邀请|成员")}</Button>}
          </PageEmpty>
        )}



      {/* Opening an account on a roster row (or re-addressing an unused invitation): core mails
          a sign-in link to this address; no password is made. */}
      <MemberDialog open={viewOpen} person={viewed} pending={!!viewed && PENDING(viewed)} withAccounts={withAccounts} actions={viewed ? actionsOf(viewed) : []}
        onRole={viewed && canSetRole(viewed) && !PENDING(viewed) ? (next) => askRole(viewed, next, "dialog") : undefined} onClose={() => setViewOpen(false)} />
      <AlertDialog open={!!revoking} onOpenChange={(o) => !o && setRevoking(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr("撤销发给 {0} 的邀请？", [revoking?.email])}</AlertDialogTitle>
            <AlertDialogDescription>{tr("邀请链接会立即失效，之后可以重新邀请。")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("取消")}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => {
              const p = revoking
              if (!p) return
              setRevoking(null)
              // Core has no "uninvite": the account is closed instead, so the link stops working.
              if (live) { write.mutate({ path: `/api/people/${p.id}/status`, method: "PUT", body: { status: "disabled" }, done: tr("已撤销发给 {0} 的邀请", [p.email]) }); return }
              setItems((all) => all.filter((x) => x.email !== p.email)); toast.success(tr("已撤销发给 {0} 的邀请", [p.email]))
            }}>{tr("撤销邀请")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={!!disabling} onOpenChange={(o) => !o && setDisabling(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{disabling && tr("停用 {0} 的账号？", [disabling.name || disabling.email])}</AlertDialogTitle>
            <AlertDialogDescription>{disableDescription}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("取消")}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => {
              const p = disabling
              if (!p) return
              setStatusOf(p, "disabled")
              setDisabling(null)
            }}>{tr("停用")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={!!roling} onOpenChange={(o) => !o && setRoling(null)}>
        <AlertDialogContent onCloseAutoFocus={(e) => { const el = roleOpener.current; if (el?.isConnected) { e.preventDefault(); el.focus() } }}>
          <AlertDialogHeader>
            <AlertDialogTitle>{roling && tr("把 {0} 改为{1}？", [roling.person.name || roling.person.email, ROLE_LABEL[roling.next]])}</AlertDialogTitle>
            <AlertDialogDescription>{roling && tr("从{0}改为{1}后，立即按「权限」页里{1}的权限生效。", [ROLE_LABEL[roling.person.role], ROLE_LABEL[roling.next]])}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("取消")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => { setRoleOf(roling!.person, roling!.next); setRoling(null) }}>{tr("修改角色")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={!!whatsApp} onOpenChange={(o) => !o && setWhatsApp(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{whatsApp?.act === "unbind" ? tr("解绑 {0} 的 WhatsApp？", [whatsApp.person.name]) : tr("给 {0} 绑定 WhatsApp", [whatsApp?.person.name])}</AlertDialogTitle>
            <AlertDialogDescription>{whatsApp?.act === "unbind"
              ? tr("{0} 解绑后，Stevin 不再认得这个号码发来的消息；要再用，需要重新配对。", [whatsApp.person.wa?.join("、")])
              : tr("Stevin 会通过飞书把一个 6 位配对码私信给对方，对方用自己的 WhatsApp 把它发给公司的 WhatsApp 号码即可完成绑定。配对码不会显示在这里。")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("取消")}</AlertDialogCancel>
            <AlertDialogAction variant={whatsApp?.act === "unbind" ? "destructive" : "default"} onClick={() => {
              const { person, act } = whatsApp!
              if (act === "unbind") write.mutate({ path: `/api/people/${person.id}/whatsapp`, method: "DELETE", done: tr("已解绑 WhatsApp"), detail: person.name })
              else write.mutate({ path: `/api/people/${person.id}/pairing-code`, detail: person.name })
              setWhatsApp(null)
            }}>{whatsApp?.act === "unbind" ? tr("解绑") : tr("发送配对码")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={!!opening} onOpenChange={(o) => !o && setOpening(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{opening?.account === "none" ? tr("为 {0} 开通账号", [opening?.name]) : tr("修改 {0} 的邀请邮箱", [opening?.name])}</AlertDialogTitle>
            <AlertDialogDescription>{tr("Stevin 会把登录链接发到这个邮箱，对方用邮箱验证码登录。")}</AlertDialogDescription>
          </AlertDialogHeader>
          <Input type="email" aria-label={tr("邮箱地址")} placeholder="jane@example.com" value={openEmail} onChange={(e) => setOpenEmail(e.target.value)} autoFocus />
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("取消")}</AlertDialogCancel>
            <AlertDialogAction disabled={!EMAIL.test(openEmail.trim())} onClick={() => { write.mutate({ path: `/api/people/${opening!.id}/invite`, body: { email: openEmail.trim() }, done: tr("已发出邀请"), detail: openEmail.trim() }); setOpening(null) }}>{tr("发送邀请")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
