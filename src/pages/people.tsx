import { MenuSelect } from "@/components/menu-select"
import { ActiveFilters, byName, FillerRows, ListFilterMenu, ListIcons, ListSearch, ListSort, ListTable, ListToolbar, NameCell, NoMatch, RowMenu, TablePager, useListTools, usePaged } from "@/components/page-table"
import { useState } from "react"
import { ChevronDown, CirclePlus, Copy, KeyRound, Mail, MessagesSquare, Undo2, UserCheck, UserPlus, UserX, X } from "lucide-react"
import { toast } from "sonner"

import { BrandIcon, BRAND_ICONS } from "@/components/brand-icon"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent } from "@/components/ui/collapsible"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { StatusBadge } from "@/components/status"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { people as seed, ROLE_LABEL, ROLES, type Role } from "@/data"
import { useDemo } from "@/demo"
import { tr } from "@/i18n"

type Person = (typeof seed)[number]
const CHANNEL_LABEL: Record<string, string> = { feishu: tr("飞书"), github: tr("GitHub"), telegram: tr("Telegram"), whatsapp: tr("WhatsApp") }
const ACCOUNT = { active: { tone: "ok", label: tr("可登录") }, disabled: { tone: "bad", label: tr("已停用") }, none: { tone: "idle", label: tr("未开账号") }, invited: { tone: "info", label: tr("已邀请") } } as const
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
// Can sign in to the console (or could, if re-enabled): not roster-only, not an invitation yet.
const LOGIN = (p: { account: string }) => p.account === "active" || p.account === "disabled"
type Invite = { key: number; email: string; role: Role }
let nextKey = 1
const blank = (): Invite => ({ key: nextKey++, email: "", role: "member" })
function emailSub(email: string) {
  const at = email.lastIndexOf("@")
  return at < 0 ? email : <>{email.slice(0, at)}<wbr />@{email.slice(at + 1)}</>
}

// Invite by email (shadcn's Card, Field, InputGroup, Button; the role is the console's MenuSelect,
// like the role column below): a head with 邀请 at its right, then one row per person — email
// with a mail icon, role — and 再添加一个 for another row (rows after the first can be removed).
// 邀请 checks each address and that it isn't a member already, then adds them to the list as
// 已邀请; a wrong one is marked in place and nothing is sent. It folds (shadcn's Collapsible,
// with the same ⌄ as MCP's tool groups) and starts folded, so the list comes first; 邀请 and
// the rows show once it is open.
// The invite form, opened by 邀请成员 at the toolbar's right and unfolding under it.
function InviteCard({ open, members, onInvite }: { open: boolean; members: Person[]; onInvite: (list: Invite[]) => void }) {
  const [rows, setRows] = useState<Invite[]>(() => [blank()])
  const [errors, setErrors] = useState<Record<number, string>>({})
  const set = (key: number, patch: Partial<Invite>) => {
    setRows((r) => r.map((x) => (x.key === key ? { ...x, ...patch } : x)))
    setErrors((e) => { const rest = { ...e }; delete rest[key]; return rest })
  }
  const filled = rows.filter((r) => r.email.trim())
  const invite = () => {
    if (!filled.length) { toast.warning(tr("至少填写一个邮箱地址。")); return }
    const seen = new Set<string>()
    const errs: Record<number, string> = {}
    for (const r of filled) {
      const e = r.email.trim().toLowerCase()
      if (!EMAIL.test(e)) errs[r.key] = tr("请输入有效的邮箱地址。")
      else if (members.some((m) => m.email.toLowerCase() === e)) errs[r.key] = tr("此用户已是工作区成员。")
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
    {/* Drawn as the table under it (and as 最近的改动 on the permissions page): a 40-tall grey
        header row with 邀请 at its end, then one 48-tall line per address. */}
    <div className="overflow-hidden rounded-xl border">
      <div className="flex h-10 items-center gap-2 bg-muted/50 pr-1.5 pl-4 text-sm">
        {tr("通过邮箱邀请新成员")}
        <Button size="sm" className="ml-auto" onClick={invite}><UserPlus data-icon="inline-start" />{tr("邀请")}</Button>
      </div>
      <ul className="divide-y border-t">
        {rows.map((r) => (
          <li key={r.key} className="grid gap-2 px-4 py-2 sm:grid-cols-2 sm:gap-4">
            <Field data-invalid={!!errors[r.key] || undefined} className="gap-1">
              <FieldLabel htmlFor={`invite-${r.key}`} className="sr-only">{tr("邮箱地址")}</FieldLabel>
              <InputGroup>
                <InputGroupAddon><Mail /></InputGroupAddon>
                <InputGroupInput id={`invite-${r.key}`} type="email" inputMode="email" autoComplete="off" placeholder="jane@example.com"
                  aria-invalid={!!errors[r.key] || undefined} value={r.email}
                  onChange={(e) => set(r.key, { email: e.target.value })}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) invite() }} />
                {rows.length > 1 && (
                  <InputGroupAddon align="inline-end">
                    <InputGroupButton size="icon-xs" aria-label={tr("移除这一行")} onClick={() => setRows((all) => all.filter((x) => x.key !== r.key))}><X /></InputGroupButton>
                  </InputGroupAddon>
                )}
              </InputGroup>
              {errors[r.key] && <FieldError>{errors[r.key]}</FieldError>}
            </Field>
            <Field>
              <FieldLabel className="sr-only">{tr("角色")}</FieldLabel>
              <MenuSelect value={r.role} label={tr("角色")} className="w-full" onValueChange={(v) => set(r.key, { role: v as Role })}
                options={ROLES.filter((x) => x !== "owner").map((x) => ({ value: x, label: ROLE_LABEL[x] }))} />
            </Field>
          </li>
        ))}
        <li className="flex h-10 items-center px-2">
          <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setRows((r) => [...r, blank()])}><CirclePlus data-icon="inline-start" />{tr("再添加一个")}</Button>
        </li>
      </ul>
    </div>
    </CollapsibleContent>
    </Collapsible>
  )
}

function ChannelIdentities({ person }: { person: Person }) {
  const channels = person.channels ?? []
  if (!channels.length) return <span className="text-xs text-muted-foreground">{tr("未绑定")}</span>
  return (
    <div className="flex items-center gap-2">
      {channels.map(({ id, account }) => {
        const label = CHANNEL_LABEL[id] ?? id
        return (
          <Tooltip key={`${id}-${account}`}>
            <TooltipTrigger asChild>
              <span role="img" tabIndex={0} aria-label={tr("{0}：{1}", [label, account])} className="inline-flex size-5 items-center justify-center text-muted-foreground">
                {BRAND_ICONS[id] ? <BrandIcon icon={BRAND_ICONS[id]} className="size-4" /> : <MessagesSquare className="size-4" />}
              </span>
            </TooltipTrigger>
            <TooltipContent className="flex flex-col gap-0.5"><span className="font-medium">{label} · {tr("已绑定")}</span><span>{account}</span></TooltipContent>
          </Tooltip>
        )
      })}
    </div>
  )
}

export function PeoplePage() {
  // A first login: the workspace has only you, its owner.
  const { fresh } = useDemo()
  const [inviting, setInviting] = useState(false)
  const [items, setItems] = useState(() => (fresh ? seed.filter((p) => p.role === "owner") : seed))
  const [role, setRole] = useState("all")
  const [acct, setAcct] = useState("all")
  const [disabling, setDisabling] = useState<Person | null>(null)
  const rows = items.filter(
    (p) =>
      (role === "all" || p.role === role) &&
      (acct === "all" || (acct === "account" ? LOGIN(p) : p.account === "none"))
  )
  const tools = useListTools(rows, (p) => `${p.name} ${p.email} ${p.dept}`, byName((p: Person) => p.name))
  const paged = usePaged(tools.rows, `${acct}|${role}|${tools.key}`)
  const update = (email: string, patch: Partial<Person>) => setItems((all) => all.map((p) => (p.email === email ? { ...p, ...patch } : p)))

  const invite = (list: Invite[]) => {
    setItems((all) => [...list.map((x) => ({ name: x.email.split("@")[0], email: x.email, dept: "", role: x.role, account: "invited" as const, ids: 0 })), ...all])
    setAcct("all"); setRole("all")
    toast(tr("已发出 {0} 封邀请", [list.length]), { description: list.map((x) => x.email).join("、") })
  }

  return (
    <div className="flex flex-col gap-4">
      <ListToolbar value={acct} onValueChange={setAcct} tabs={[
        { value: "all", label: tr("全部"), count: items.length },
        { value: "account", label: tr("可登录"), count: items.filter(LOGIN).length },
        { value: "roster", label: tr("仅通讯录"), count: items.filter((p) => p.account === "none").length },
      ]}>
        <ListIcons>
          <ListSearch value={tools.q} onChange={tools.setQ} label={tr("搜索成员")} />
          <ListFilterMenu value={role} onValueChange={setRole} label={tr("按角色筛选")} all={tr("全部角色")} options={ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r] }))} />
          <ListSort value={tools.sort} onValueChange={tools.setSort} options={byName((p: Person) => p.name)} />
        </ListIcons>
        {/* 邀请成员 sits after the role filter; the form unfolds under the toolbar. */}
        <Button aria-expanded={inviting} onClick={() => setInviting((v) => !v)} className="group/inv">
          <UserPlus data-icon="inline-start" />{tr("邀请成员")}<ChevronDown data-icon="inline-end" className="transition-transform group-aria-expanded/inv:rotate-180" />
        </Button>
      </ListToolbar>
      <ActiveFilters items={role === "all" ? [] : [{ label: `${tr("角色")}：${ROLE_LABEL[role as Role]}`, onClear: () => setRole("all") }]} />
      <InviteCard open={inviting} members={items} onInvite={(list) => { invite(list); setInviting(false) }} />

      {tools.rows.length ? (
          <ListTable>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>{tr("成员")}</TableHead>
                <TableHead className="w-28">{tr("状态")}</TableHead>
                <TableHead className="hidden w-28 sm:table-cell">{tr("角色")}</TableHead>
                <TableHead className="hidden w-28 md:table-cell">{tr("已绑定渠道")}</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {paged.rows.map((p) => (
                <TableRow key={p.email} className="group/row">
                  <TableCell className="max-w-0">
                    <NameCell media={<Avatar><AvatarFallback>{p.name.slice(0, 1)}</AvatarFallback></Avatar>} title={p.name}
                      badge={p.role === "owner" && <Badge variant="secondary">{tr("所有者")}</Badge>}
                      sub={emailSub(p.email)} subTitle={p.email} wrapSub />
                  </TableCell>
                  <TableCell><StatusBadge tone={ACCOUNT[p.account].tone}>{ACCOUNT[p.account].label}</StatusBadge></TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <MenuSelect className="border-transparent bg-transparent shadow-none hover:bg-muted focus-visible:bg-muted [&_svg]:opacity-0 group-hover/row:[&_svg]:opacity-100 focus-visible:[&_svg]:opacity-100 data-[state=open]:[&_svg]:opacity-100 pointer-coarse:[&_svg]:opacity-100 [&_svg]:transition-opacity" size="sm" value={p.role} disabled={p.role === "owner"} label={tr("{0} 的角色", [p.name])}
                      onValueChange={(v) => { update(p.email, { role: v as Role }); toast(tr("{0} 的角色已改为{1}", [p.name, ROLE_LABEL[v as Role]])) }}
                      options={ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r], disabled: r === "owner" }))} />
                  </TableCell>
                  <TableCell className="hidden md:table-cell"><ChannelIdentities person={p} /></TableCell>
                  <TableCell>
                    <RowMenu items={[
                      { label: tr("复制邮箱"), icon: Copy, onSelect: () => { navigator.clipboard?.writeText(p.email); toast(tr("已复制")) } },
                      "separator",
                      ...(p.account === "invited"
                        ? [
                            { label: tr("重发邀请"), icon: Mail, onSelect: () => toast(tr("已重新发送邀请"), { description: p.email }) },
                            { label: tr("撤回邀请"), icon: Undo2, destructive: true, onSelect: () => { setItems((all) => all.filter((x) => x.email !== p.email)); toast(tr("已撤回 {0} 的邀请", [p.email])) } },
                          ]
                        : p.account === "none"
                        ? [{ label: tr("开账号"), icon: UserPlus, onSelect: () => { update(p.email, { account: "active" }); toast(tr("已在飞书发送 {0} 和临时密码", [p.email])) } }]
                        : [
                            { label: tr("重发密码"), icon: KeyRound, onSelect: () => toast(tr("已重发密码")) },
                            p.account === "active"
                              ? { label: tr("停用"), icon: UserX, destructive: true, disabled: p.role === "owner", onSelect: () => setDisabling(p) }
                              : { label: tr("启用"), icon: UserCheck, onSelect: () => update(p.email, { account: "active" }) },
                          ]),
                    ]} />
                  </TableCell>
                </TableRow>
              ))}
              <FillerRows paged={paged} cols={5} />
            </TableBody>
          </ListTable>
        ) : <NoMatch onClear={() => { setAcct("all"); setRole("all"); tools.setQ("") }} />}
      <TablePager paged={paged} />

      <AlertDialog open={!!disabling} onOpenChange={(o) => !o && setDisabling(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr("停用 {0} 的账号？", [disabling?.name])}</AlertDialogTitle>
            <AlertDialogDescription>{tr("对方会立即退出所有设备，之后无法登录控制台。飞书里仍然可以跟 Stevin 对话。随时可以再启用。")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("取消")}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => { update(disabling!.email, { account: "disabled" }); toast(tr("已停用 {0}", [disabling!.name])); setDisabling(null) }}>{tr("停用")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
