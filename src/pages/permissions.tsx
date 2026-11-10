import { useDraftGuard } from "@/components/draft-guard"
import { ListToolbar, PageEmpty } from "@/components/page-table"
import { Check, ChevronDown, ChevronRight, CircleHelp, History, Pencil, ShieldCheck } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Collapsible, CollapsibleContent } from "@/components/ui/collapsible"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { MenuSelect } from "@/components/menu-select"
import { cn } from "@/lib/utils"
import { ROLES, type Role } from "@/data"
import { permissionGroups, PERMISSION_ROLE_LABEL as ROLE_LABEL, PERMISSION_VALUE_LABEL as VALUE_LABEL, type PermissionRow as Row, type PermissionValue as Value } from "@/permissions-data"
import { tr } from "@/i18n"
import { useDemo } from "@/demo"

// The console's permission table, in shadcn's data-table shape: one bordered box (a hairline,
// the cards' 12px corners, no card padding), a 40-tall head on a muted band, a column per role
// (its ✎ edits that column). The permissions sit in three groups; a group is a 48-tall row on
// a faint band with a keyboard-accessible disclosure button, counting what each role has.
// A permission is a 48-tall row: its name, its id in mono after it. A cell is a tick (a
// permission), a scope (无 · 本人 · 全部) or an ask level.
//
// Editing is by column: ✎ on a role turns its cells into controls (a checkbox, or a menu of
// scopes or ask levels) on a faint band, widened to 160 so the menus read in full, and the ✎
// becomes 取消 / 保存; the other columns wait. A cell
// that differs from the default is tinted, in any column, and 已修改 counts them (its segment
// shows only the permissions that differ). 保存 saves the column and adds each change to
// 最近的改动.
type GroupId = string
type Group = (typeof permissionGroups)[number]
const GROUPS = permissionGroups
const allowed = (value: Value) => value !== "deny" && value !== "none"
type AuditEntry = { who: string; what: string; to: string; at: string }
const savedAudits: Partial<Record<"fresh" | "demo", AuditEntry[]>> = {}
const savedPermissions: Partial<Record<"fresh" | "demo", Record<GroupId, Row[]>>> = {}
const DEFAULTS = Object.fromEntries(GROUPS.map((g) => [g.id, g.rows]))
const copy = () => Object.fromEntries(GROUPS.map((g) => [g.id, g.rows.map((r) => ({ ...r, v: { ...r.v } }))]))
const changed = (g: GroupId, row: Row, r: Role) => DEFAULTS[g].find((d) => d.id === row.id)!.v[r] !== row.v[r]

function GroupRows({ g, rows, open, onToggle, editing, onChange, last }: {
  g: Group
  last: boolean
  rows: Row[]
  open: boolean
  onToggle: () => void
  editing: Role | null
  onChange: (rowId: string, v: Value) => void
}) {
  return (
    <>
      <TableBody className={last && !open ? "[&_tr:last-child]:border-b-0" : "[&_tr:last-child]:border-b"}>
      <TableRow className="h-12 bg-muted/30 hover:bg-muted/60">
        <TableCell className="pl-2 font-medium text-foreground">
          <Button id={`permission-trigger-${g.id}`} variant="ghost" className="h-auto min-h-9 w-full justify-start gap-2 px-1 text-left whitespace-normal" aria-expanded={open} aria-controls={`permission-group-${g.id}`} onClick={onToggle}>
            <ChevronRight aria-hidden="true" className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-90")} /><span>{g.title}</span>
          </Button>
        </TableCell>
        {ROLES.map((r) => <TableCell key={r} className="text-center text-muted-foreground tabular-nums">{rows.filter((x) => allowed(x.v[r])).length}/{rows.length}</TableCell>)}
      </TableRow>
      </TableBody>
      <TableBody className={last ? undefined : "[&_tr:last-child]:border-b"} id={`permission-group-${g.id}`} aria-labelledby={`permission-trigger-${g.id}`} hidden={!open}>
      {rows.map((row) => (
        <TableRow key={row.id} className="h-12 hover:bg-transparent">
          <TableCell className="pl-9">
            <div className="flex flex-col gap-1">
            <span className="flex min-w-0 items-start gap-1">
              <span className="min-w-0 whitespace-normal break-words leading-5 text-foreground">{row.label}</span>
              <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon-xs" aria-label={tr("查看权限标识：{0}", [row.label])} className="shrink-0 text-muted-foreground"><CircleHelp className="size-3" /></Button></TooltipTrigger><TooltipContent className="max-w-sm"><code>{row.id}</code>{row.scopeHint && <p className="mt-1 leading-5">{row.scopeHint}</p>}</TooltipContent></Tooltip>
            </span>
            <p className="text-xs leading-5 whitespace-normal text-muted-foreground">{row.description}</p>
            </div>
          </TableCell>
          {ROLES.map((r) => (
            <TableCell key={r} className={cn("text-center whitespace-normal break-words leading-5", changed(g.id, row, r) ? "bg-warning-soft" : editing === r && "bg-muted/40")}>
              {editing !== r ? (row.scoped ? <span className="text-xs">{VALUE_LABEL[row.v[r]]}</span> : <span className="inline-flex items-center justify-center">{row.v[r] === "allow" ? <Check aria-hidden="true" className="size-4" /> : <span aria-hidden="true" className="text-muted-foreground">—</span>}<span className="sr-only">{VALUE_LABEL[row.v[r]]}</span></span>) : row.scoped ? (
                <MenuSelect size="sm" value={row.v[r]} onValueChange={(v) => onChange(row.id, v as Value)} label={`${ROLE_LABEL[r]} · ${row.label}`}
                  className="w-full" align="end" options={row.choices.map((value) => ({ value, label: VALUE_LABEL[value] }))} />
              ) : (
                <Checkbox checked={row.v[r] === "allow"} onCheckedChange={(v) => onChange(row.id, v === true ? "allow" : "deny")} aria-label={`${ROLE_LABEL[r]} · ${row.label}`} className="mx-auto flex" />
              )}
            </TableCell>
          ))}
        </TableRow>
      ))}
      </TableBody>
    </>
  )
}

export function PermissionsPage() {
  const [auditOpen, setAuditOpen] = useState(false)
  // Every group starts folded: the page opens as a list of what can be set.
  const [openGroups, setOpenGroups] = useState<GroupId[]>([])
  const { fresh } = useDemo()
  const [perms, setPerms] = useState(() => savedPermissions[fresh ? "fresh" : "demo"] ?? copy())
  const [audit, setAudit] = useState(() => savedAudits[fresh ? "fresh" : "demo"] ?? [])
  const [editing, setEditing] = useState<Role | null>(null)
  const [before, setBefore] = useState(perms)
  const dirty = editing !== null && JSON.stringify(perms) !== JSON.stringify(before)
  const guard = useDraftGuard(dirty)
  const cancel = () => guard.commit(() => { setPerms(before); setEditing(null) })
  // As every list page: segments over the table, 全部 and 已修改 (only what differs from the default).
  const [view, setView] = useState("all")
  const onlyCustom = view === "custom"

  const total = GROUPS.reduce((n, g) => n + perms[g.id].length, 0)
  const custom = GROUPS.reduce((n, g) => n + perms[g.id].filter((row) => ROLES.some((r) => changed(g.id, row, r))).length, 0)
  const visibleGroups = GROUPS.map((g) => ({ g, rows: onlyCustom ? perms[g.id].filter((row) => ROLES.some((r) => changed(g.id, row, r))) : perms[g.id] })).filter(({ rows }) => rows.length > 0)
  const startEdit = (r: Role) => { setAuditOpen(false); setBefore(perms); setEditing(r); setOpenGroups(GROUPS.map((g) => g.id)) }
  const done = () => {
    const r = editing!
    const changes = GROUPS.flatMap((g) => perms[g.id].filter((row, i) => before[g.id][i].v[r] !== row.v[r]).map((row) => ({ who: tr("陈思远"), what: tr("修改了 {0} · {1}", [ROLE_LABEL[r], row.label]), to: VALUE_LABEL[row.v[r]], at: tr("刚刚") })))
    guard.commit(() => { savedPermissions[fresh ? "fresh" : "demo"] = perms; setEditing(null) })
    if (!changes.length) return toast(tr("没有改动"), { description: ROLE_LABEL[r] })
    setAudit((a) => { const next = [...changes.reverse(), ...a]; savedAudits[fresh ? "fresh" : "demo"] = next; return next })
    toast(tr("已保存{0}的权限", [ROLE_LABEL[r]]), { description: tr("{0} 处改动，已记在「最近的改动」里。", [changes.length]) })
  }
  const change = (g: GroupId) => (rowId: string, v: Value) =>
    setPerms((p) => ({ ...p, [g]: p[g].map((row) => (row.id === rowId ? { ...row, v: { ...row.v, [editing!]: v } } : row)) }))

  return (
    <div className="flex flex-col gap-4">
      <ListToolbar value={view} onValueChange={(next) => { setView(next); if (next === "custom") setOpenGroups(GROUPS.map((g) => g.id)) }} tabs={[
        { value: "all", label: tr("全部|权限"), count: total },
        { value: "custom", label: tr("已修改|权限"), count: custom },
      ]}>
        <Tooltip>
          <TooltipTrigger asChild><Button variant="ghost" size="icon" aria-label={tr("这页怎么用")}><CircleHelp /></Button></TooltipTrigger>
          <TooltipContent className="max-w-72">{tr("展开权限分组，点击角色旁的编辑图标修改该列，完成后点击「保存」。与默认值不同的单元格会高亮显示。")}</TooltipContent>
        </Tooltip>
        {/* As 邀请成员 on the people page: an outline button at the toolbar's end, the card
            unfolding under the toolbar. */}
        {editing ? <>
          <Button variant="outline" onClick={cancel}>{tr("取消")}</Button>
          <Button disabled={!dirty} onClick={done}>{tr("保存")}</Button>
        </> : <Button variant="outline" aria-expanded={auditOpen} onClick={() => setAuditOpen((v) => !v)} className="group/aud">
          <History data-icon="inline-start" />{tr("最近的改动")}<ChevronDown data-icon="inline-end" className="transition-transform group-aria-expanded/aud:rotate-180" />
        </Button>}
      </ListToolbar>

      <Collapsible open={auditOpen}>
        <CollapsibleContent>
          {/* Drawn as the table below it: the same box, a 40-tall grey header row, 40-tall lines. */}
          <div className="overflow-hidden rounded-xl border">
            <div className="flex h-10 items-center bg-muted/50 px-4 text-sm">
              {tr("最近的改动")}
              <span className="ml-auto text-xs font-normal text-muted-foreground tabular-nums">{tr("{0} 条", [audit.length])}</span>
            </div>
            <ul className="divide-y border-t">
              {!audit.length && <li className="flex h-10 items-center px-4 text-sm text-muted-foreground">{tr("尚无权限变更记录。")}</li>}
              {audit.map((a, i) => (
                <li key={i} className="flex min-h-10 flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2 text-sm sm:flex-nowrap sm:py-0">
                  <span className="shrink-0 text-foreground">{a.who}</span>
                  <span className="min-w-0 text-muted-foreground sm:truncate">{a.what}</span>
                  {a.to && <Badge variant="outline" className="shrink-0">{a.to}</Badge>}
                  <span className="ml-auto shrink-0 pl-2 text-xs text-muted-foreground tabular-nums">{a.at}</span>
                </li>
              ))}
            </ul>
          </div>
        </CollapsibleContent>
      </Collapsible>

      {onlyCustom && !custom && !editing ? (
        <PageEmpty compact icon={<ShieldCheck />} title={tr("正在使用默认权限")} description={tr("切换到「全部」，点击角色旁的编辑图标即可修改。")} />
      ) : (
      <>
      <div className="overflow-x-auto rounded-xl border">
        <Table className="min-w-[640px] table-fixed">
          <TableHeader className="bg-muted/50">
            <TableRow className="hover:bg-transparent">
              <TableHead className="h-10 w-[40%] pl-4">{tr("权限")}</TableHead>
              {ROLES.map((r) => (
                <TableHead key={r} className="h-10 text-center">
                  <span className={cn("inline-flex items-center gap-1", editing === r && "rounded-md bg-muted px-2 py-1 text-foreground")}>{ROLE_LABEL[r]}
                    {editing !== r && <Button variant="ghost" size="icon-xs" disabled={editing !== null} aria-label={tr("编辑{0}的权限", [ROLE_LABEL[r]])} onClick={() => startEdit(r)}><Pencil /></Button>}
                  </span>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
            {visibleGroups.map(({ g, rows }, index) => {
              return <GroupRows key={g.id} g={g} rows={rows} last={index === visibleGroups.length - 1} open={openGroups.includes(g.id)} editing={editing} onChange={change(g.id)}
                onToggle={() => setOpenGroups((o) => (o.includes(g.id) ? o.filter((x) => x !== g.id) : [...o, g.id]))} />
            })}
        </Table>
      </div>
      <div className="flex flex-wrap items-center gap-2 px-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1"><Check className="size-3.5" aria-hidden="true" />{tr("有")}</span>
        <span aria-hidden="true">·</span>
        <span className="inline-flex items-center gap-1"><Checkbox checked={false} disabled aria-hidden="true" className="size-3.5" />{tr("没有")}</span>
        <span aria-hidden="true">·</span>
        <span>— {tr("不适用")}</span>
      </div>
      </>
      )}

    </div>
  )
}
