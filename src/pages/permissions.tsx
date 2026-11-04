import { ListToolbar, PageEmpty } from "@/components/page-table"
import { Check, ChevronDown, ChevronRight, CircleHelp, History, Pencil, ShieldCheck } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Collapsible, CollapsibleContent } from "@/components/ui/collapsible"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { MenuSelect } from "@/components/menu-select"
import { cn } from "@/lib/utils"
import { agentPerms, ASK_LABEL, permChanges, consolePerms, dataPerms, ROLE_LABEL, ROLES, SCOPE_LABEL, type AskLevel, type Role, type Scope } from "@/data"
import { tr } from "@/i18n"
import { useDemo } from "@/demo"

// The console's permission table, in shadcn's data-table shape: one bordered box (a hairline,
// the cards' 12px corners, no card padding), a 40-tall head on a muted band, a column per role
// (its ✎ edits that column). The permissions sit in three groups; a group is a 48-tall row on
// a faint band that folds and unfolds wherever it is clicked, counting what each role has.
// A permission is a 48-tall row: its name, its id in mono after it. A cell is a tick (a
// permission), a scope (无 · 本人 · 全部) or an ask level.
//
// Editing is by column: ✎ on a role turns its cells into controls (a checkbox, or a menu of
// scopes or ask levels) on a faint band, widened to 160 so the menus read in full, and the ✎
// becomes 完成; the other columns wait. A cell
// that differs from the default is tinted, in any column, and 已修改 counts them (its segment
// shows only the permissions that differ). 完成 saves the column and adds each change to
// 最近的改动.
type Value = boolean | Scope | AskLevel
type Row = { id: string; label: string; v: Record<Role, Value> }
type GroupId = "console" | "agent" | "data"
type Group = { id: GroupId; title: string; on: (v: Value) => boolean; show: (v: Value) => React.ReactNode; text: (v: Value) => string; options?: Record<string, string> }

const GROUPS: Group[] = [
  { id: "console", title: tr("控制台"), on: (v) => v === true, show: (v) => (v ? <Check className="mx-auto size-4" /> : null), text: (v) => (v ? tr("允许") : tr("不允许")) },
  { id: "agent", title: tr("Agent 在对话中可自行决定的范围"), on: (v) => v !== "ask", show: (v) => <span className="text-xs">{ASK_LABEL[v as AskLevel]}</span>, text: (v) => ASK_LABEL[v as AskLevel], options: ASK_LABEL },
  { id: "data", title: tr("数据与 Agent"), on: (v) => v !== "none", show: (v) => <span className="text-xs">{SCOPE_LABEL[v as Scope]}</span>, text: (v) => SCOPE_LABEL[v as Scope], options: SCOPE_LABEL },
]
const DEFAULTS: Record<GroupId, Row[]> = { console: consolePerms, agent: agentPerms, data: dataPerms }
// The workspace's permissions: the defaults with its changes applied (none on a first login).
const copy = (fresh: boolean) => {
  const p = Object.fromEntries(Object.entries(DEFAULTS).map(([k, rows]) => [k, rows.map((r) => ({ ...r, v: { ...r.v } }))])) as Record<GroupId, Row[]>
  if (!fresh) for (const c of permChanges) p[c.group].find((r) => r.id === c.id)!.v[c.role] = c.v
  return p
}
const textOf = (g: GroupId, v: Value) => GROUPS.find((x) => x.id === g)!.text(v)
const labelOf = (g: GroupId, id: string) => DEFAULTS[g].find((r) => r.id === id)!.label
const changed = (g: GroupId, row: Row, r: Role) => DEFAULTS[g].find((d) => d.id === row.id)!.v[r] !== row.v[r]

function GroupRows({ g, rows, open, onToggle, editing, onChange }: {
  g: Group
  rows: Row[]
  open: boolean
  onToggle: () => void
  editing: Role | null
  onChange: (rowId: string, v: Value) => void
}) {
  return (
    <>
      <TableRow className="h-12 cursor-pointer bg-muted/30 hover:bg-muted/60" onClick={onToggle} aria-expanded={open}>
        <TableCell className="pl-3 font-medium text-foreground">
          <span className="flex items-center gap-2"><ChevronRight className={`size-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-90" : ""}`} /><span className="truncate">{g.title}</span></span>
        </TableCell>
        {ROLES.map((r) => <TableCell key={r} className="text-center text-muted-foreground tabular-nums">{rows.filter((x) => g.on(x.v[r])).length}/{rows.length}</TableCell>)}
      </TableRow>
      {open && rows.map((row) => (
        <TableRow key={row.id} className="h-12 hover:bg-transparent">
          <TableCell className="pl-9">
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate text-foreground">{row.label}</span>
              <Badge variant="outline" className="hidden max-w-full shrink truncate font-mono font-normal lg:inline-flex">{row.id}</Badge>
            </span>
          </TableCell>
          {ROLES.map((r) => (
            <TableCell key={r} className={cn("text-center", changed(g.id, row, r) ? "bg-warning-soft" : editing === r && "bg-muted/40")}>
              {editing !== r ? g.show(row.v[r]) : g.options ? (
                <MenuSelect size="sm" value={row.v[r] as string} onValueChange={(v) => onChange(row.id, v as Value)} label={`${ROLE_LABEL[r]} · ${row.label}`}
                  className="w-full" align="end" options={Object.entries(g.options).map(([value, label]) => ({ value, label }))} />
              ) : (
                <Checkbox checked={row.v[r] as boolean} onCheckedChange={(v) => onChange(row.id, v === true)} aria-label={`${ROLE_LABEL[r]} · ${row.label}`} className="mx-auto flex" />
              )}
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  )
}

export function PermissionsPage() {
  const [auditOpen, setAuditOpen] = useState(false)
  // Every group starts folded: the page opens as a list of what can be set.
  const [openGroups, setOpenGroups] = useState<GroupId[]>([])
  const { fresh } = useDemo()
  const [perms, setPerms] = useState(() => copy(fresh))
  const [audit, setAudit] = useState(() => fresh ? [] : permChanges.map((c) => ({ who: c.who, what: tr("修改了 {0} · {1}", [ROLE_LABEL[c.role], labelOf(c.group, c.id)]), to: textOf(c.group, c.v), at: c.at })))
  const [editing, setEditing] = useState<Role | null>(null)
  const [before, setBefore] = useState(perms)
  // As every list page: segments over the table, 全部 and 已修改 (only what differs from the default).
  const [view, setView] = useState("all")
  const onlyCustom = view === "custom"

  const total = GROUPS.reduce((n, g) => n + perms[g.id].length, 0)
  const custom = GROUPS.reduce((n, g) => n + perms[g.id].filter((row) => ROLES.some((r) => changed(g.id, row, r))).length, 0)
  const startEdit = (r: Role) => { setBefore(perms); setEditing(r); setOpenGroups(GROUPS.map((g) => g.id)) }
  const done = () => {
    const r = editing!
    const changes = GROUPS.flatMap((g) => perms[g.id].filter((row, i) => before[g.id][i].v[r] !== row.v[r]).map((row) => ({ who: tr("陈思远"), what: tr("修改了 {0} · {1}", [ROLE_LABEL[r], row.label]), to: g.text(row.v[r]), at: tr("刚刚") })))
    setEditing(null)
    if (!changes.length) return toast(tr("没有改动"), { description: ROLE_LABEL[r] })
    setAudit((a) => [...changes.reverse(), ...a])
    toast(tr("已保存{0}的权限", [ROLE_LABEL[r]]), { description: tr("{0} 处改动，已记在「最近的改动」里。", [changes.length]) })
  }
  const change = (g: GroupId) => (rowId: string, v: Value) =>
    setPerms((p) => ({ ...p, [g]: p[g].map((row) => (row.id === rowId ? { ...row, v: { ...row.v, [editing!]: v } } : row)) }))

  return (
    <div className="flex flex-col gap-4">
      <ListToolbar value={view} onValueChange={setView} tabs={[
        { value: "all", label: tr("全部|权限"), count: total },
        { value: "custom", label: tr("已修改|权限"), count: custom },
      ]}>
        <Tooltip>
          <TooltipTrigger asChild><Button variant="ghost" size="icon" aria-label={tr("这页怎么用")}><CircleHelp /></Button></TooltipTrigger>
          <TooltipContent className="max-w-72">{tr("点角色名旁的笔编辑这一列，改完点「完成」。和默认值不同的格子会着色。")}</TooltipContent>
        </Tooltip>
        {/* As 邀请成员 on the people page: an outline button at the toolbar's end, the card
            unfolding under the toolbar. */}
        <Button variant="outline" aria-expanded={auditOpen} onClick={() => setAuditOpen((v) => !v)} className="group/aud">
          <History data-icon="inline-start" />{tr("最近的改动")}<ChevronDown data-icon="inline-end" className="transition-transform group-aria-expanded/aud:rotate-180" />
        </Button>
      </ListToolbar>

      <Collapsible open={auditOpen}>
        <CollapsibleContent>
          <Card size="sm">
            <CardHeader className="border-b">
              <CardTitle className="flex h-7 items-center">{tr("最近的改动")}</CardTitle>
              <CardAction className="flex h-7 items-center text-sm text-muted-foreground tabular-nums">{tr("{0} 条", [audit.length])}</CardAction>
            </CardHeader>
            <CardContent>
              {audit.length ? (
                <ul className="-my-1.5 divide-y">
                  {audit.map((a, i) => (
                    <li key={i} className="flex min-h-9 flex-wrap items-center gap-x-2 gap-y-1 py-1.5 text-sm sm:flex-nowrap">
                      <span className="shrink-0 text-foreground">{a.who}</span>
                      <span className="min-w-0 text-muted-foreground sm:truncate">{a.what}</span>
                      {a.to && <Badge variant="outline" className="shrink-0">{a.to}</Badge>}
                      <span className="ml-auto shrink-0 pl-2 text-xs text-muted-foreground tabular-nums">{a.at}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted-foreground">{tr("还没有改动。")}</p>}
            </CardContent>
          </Card>
        </CollapsibleContent>
      </Collapsible>

      {onlyCustom && !custom && !editing ? (
        <PageEmpty compact icon={<ShieldCheck />} title={tr("都是默认权限")} description={tr("点角色名旁的笔修改；和默认不同的权限会列在这里。")} />
      ) : (
      <div className="overflow-x-auto rounded-xl border">
        <Table className="min-w-[640px] table-fixed">
          <TableHeader className="bg-muted/50">
            <TableRow className="hover:bg-transparent">
              <TableHead className="h-10 w-[40%] pl-4">{tr("权限")}</TableHead>
              {ROLES.map((r) => (
                <TableHead key={r} className={cn("h-10 text-center", editing === r && "w-40")}>
                  <span className="inline-flex items-center gap-1">{ROLE_LABEL[r]}
                    {editing === r ? (
                      <Button size="xs" className="ml-1" onClick={done}>{tr("完成")}</Button>
                    ) : (
                      <Button variant="ghost" size="icon-xs" disabled={editing !== null} aria-label={tr("编辑{0}的权限", [ROLE_LABEL[r]])} onClick={() => startEdit(r)}><Pencil /></Button>
                    )}
                  </span>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {GROUPS.map((g) => {
              const rows = onlyCustom ? perms[g.id].filter((row) => ROLES.some((r) => changed(g.id, row, r))) : perms[g.id]
              if (!rows.length) return null
              return <GroupRows key={g.id} g={g} rows={rows} open={onlyCustom || openGroups.includes(g.id)} editing={editing} onChange={change(g.id)}
                onToggle={() => setOpenGroups((o) => (o.includes(g.id) ? o.filter((x) => x !== g.id) : [...o, g.id]))} />
            })}
          </TableBody>
        </Table>
      </div>
      )}

    </div>
  )
}
