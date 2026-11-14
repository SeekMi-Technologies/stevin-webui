import { useDraftGuard } from "@/components/draft-guard"
import { ListToolbar, PageEmpty } from "@/components/page-table"
import { Check, ChevronDown, ChevronRight, CircleHelp, History, Pencil, ShieldCheck } from "lucide-react"
import { useMemo, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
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
import { lang, tr } from "@/i18n"
import { useDemo } from "@/demo"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { CircleAlert, RotateCw } from "lucide-react"
import { api, ApiError } from "@/lib/api"
import { stamp } from "@/lib/tasks"
import type { AuditEntry as CoreAudit, PermissionsView } from "@/lib/permissions"
import { useSession } from "@/session"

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
type Group = { id: GroupId; title: string; rows: Row[] }
// The lowest step of any domain: a cell at it grants nothing (a ladder's lowest still allows,
// it only asks every time).
const allowed = (value: Value) => value !== "deny" && value !== "none"
type AuditEntry = { who: string; what: string; to: string; at: string }
const savedAudits: Partial<Record<"fresh" | "demo", AuditEntry[]>> = {}
const savedPermissions: Partial<Record<"fresh" | "demo", Record<GroupId, Row[]>>> = {}

// What the table draws, from the demo's snapshot or from core: the groups and their rows (each
// row's v the values in effect), each cell's default, and the words for roles and values.
type Model = {
  groups: Group[]
  defaults: Record<GroupId, Row[]>
  roleLabel: Record<Role, string>
  valueLabel: (row: Row, value: Value) => string
}
const demoModel: Model = {
  groups: permissionGroups,
  defaults: Object.fromEntries(permissionGroups.map((g) => [g.id, g.rows])),
  roleLabel: ROLE_LABEL,
  valueLabel: (_row, value) => VALUE_LABEL[value],
}
const copyOf = (groups: Group[]) => Object.fromEntries(groups.map((g) => [g.id, g.rows.map((r) => ({ ...r, v: { ...r.v } }))]))
const isChanged = (model: Model) => (g: GroupId, row: Row, r: Role) => model.defaults[g]?.find((d) => d.id === row.id)?.v[r] !== row.v[r]

// Core's grid as the table's model. Names come from core (#1081); a description from the demo's
// snapshot where it has one, since core keeps none.
function liveModel(view: PermissionsView): Model {
  const snapshot = new Map(permissionGroups.flatMap((g) => g.rows).map((row) => [row.id, row]))
  const labels = view.labels
  const order: string[] = []
  for (const row of view.permissions) if (!order.includes(row.group)) order.push(row.group)
  const rowOf = (row: PermissionsView["permissions"][number], values: Record<Role, Record<string, string>>): Row => ({
    id: row.id,
    label: labels?.permissions[row.id] ?? snapshot.get(row.id)?.label ?? row.id,
    description: snapshot.get(row.id)?.description ?? "",
    scopeHint: snapshot.get(row.id)?.scopeHint,
    scoped: row.select,
    choices: row.choices as Value[],
    v: Object.fromEntries(ROLES.map((r) => [r, (values[r]?.[row.id] ?? row.choices[0]) as Value])) as Record<Role, Value>,
    prefix: row.prefix,
  })
  const group = (values: Record<Role, Record<string, string>>) => order.map((id) => ({
    id, title: labels?.groups[id] ?? id, rows: view.permissions.filter((row) => row.group === id).map((row) => rowOf(row, values)),
  }))
  return {
    groups: group(view.matrix),
    defaults: Object.fromEntries(group(view.seeds).map((g) => [g.id, g.rows])),
    roleLabel: Object.fromEntries(ROLES.map((r) => [r, labels?.roles[r] ?? ROLE_LABEL[r]])) as Record<Role, string>,
    valueLabel: (row, value) => labels?.choices[`${row.prefix ?? ""}${value}`] ?? VALUE_LABEL[value] ?? value,
  }
}

function GroupRows({ g, rows, open, onToggle, editing, onChange, last, model }: {
  g: Group
  last: boolean
  rows: Row[]
  open: boolean
  onToggle: () => void
  editing: Role | null
  onChange: (rowId: string, v: Value) => void
  model: Model
}) {
  const changed = isChanged(model)
  const VALUE_LABEL = { label: (row: Row, v: Value) => model.valueLabel(row, v) }
  const ROLE_LABEL = model.roleLabel
  return (
    <>
      <TableBody className={last && !open ? "[&_tr:last-child]:border-b-0" : "[&_tr:last-child]:border-b"}>
      <TableRow className="h-12 hover:bg-transparent">
        <TableCell className="rounded-l-lg bg-muted/30 pl-2 font-medium text-foreground">
          <Button id={`permission-trigger-${g.id}`} variant="ghost" className="h-auto min-h-9 w-full justify-start gap-2 px-1 text-left whitespace-normal" aria-expanded={open} aria-controls={`permission-group-${g.id}`} onClick={onToggle}>
            <ChevronRight aria-hidden="true" className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-90")} /><span>{g.title}</span>
          </Button>
        </TableCell>
        {ROLES.map((r, index) => <TableCell key={r} className={cn("bg-muted/30 text-center text-muted-foreground tabular-nums", index === ROLES.length - 1 && "rounded-r-lg")}>{rows.filter((x) => allowed(x.v[r])).length}/{rows.length}</TableCell>)}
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
              {editing !== r ? (row.scoped ? <span className="text-xs">{VALUE_LABEL.label(row, row.v[r])}</span> : <span className="inline-flex items-center justify-center">{row.v[r] === "allow" ? <Check aria-hidden="true" className="size-4" /> : <span aria-hidden="true" className="text-muted-foreground">—</span>}<span className="sr-only">{VALUE_LABEL.label(row, row.v[r])}</span></span>) : row.scoped ? (
                <MenuSelect size="sm" value={row.v[r]} onValueChange={(v) => onChange(row.id, v as Value)} label={`${ROLE_LABEL[r]} · ${row.label}`}
                  className="w-full" align="end" options={row.choices.map((value) => ({ value, label: VALUE_LABEL.label(row, value) }))} />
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
  const { live } = useSession()
  const queries = useQueryClient()
  const view = useQuery({ queryKey: ["permissions", lang], queryFn: () => api<PermissionsView>(`/api/permissions?lang=${lang}`), enabled: live })
  const audit = useQuery({ queryKey: ["permissions", "audit"], queryFn: () => api<{ entries: CoreAudit[] }>("/api/permissions/audit?limit=50"), enabled: live })
  const model = useMemo(() => view.data ? liveModel(view.data) : null, [view.data])
  if (!live) return <PermissionsTable model={demoModel} />
  if (view.error) return (
    <Alert variant="destructive">
      <CircleAlert />
      <AlertTitle>{tr("权限加载失败")}</AlertTitle>
      <AlertDescription>{view.error instanceof ApiError && typeof view.error.detail === "string" ? view.error.detail : tr("请求失败，请重试")}</AlertDescription>
      <Button variant="outline" size="sm" className="col-start-2 mt-2 w-fit" onClick={() => void view.refetch()}><RotateCw data-icon="inline-start" />{tr("重试")}</Button>
    </Alert>
  )
  if (!model) return <div aria-busy="true" className="h-64" />
  const permLabel = (id: string) => model.groups.flatMap((g) => g.rows).find((row) => row.id === id)
  const entries: AuditEntry[] = (audit.data?.entries ?? []).map((e) => {
    const row = permLabel(e.permission)
    const role = model.roleLabel[e.target as Role]
    const value = (v: string) => row ? model.valueLabel(row, v as Value) : v
    return {
      who: e.actor,
      what: row && role ? tr("修改了 {0} · {1}", [role, row.label]) : [e.action, e.target, e.permission].filter(Boolean).join(" · "),
      to: e.before || e.after ? `${e.before ? value(e.before) : "—"} → ${e.after ? value(e.after) : "—"}` : "",
      at: stamp(e.ts)?.toLocaleString(lang === "en" ? "en-US" : "zh-CN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }) ?? e.ts,
    }
  })
  // One PUT per changed cell, in order; core audits each. Whatever went through stays saved.
  const save = async (role: Role, cells: { id: string; value: Value }[]) => {
    const failed: string[] = []
    for (const cell of cells) {
      try { await api(`/api/permissions/${role}/${cell.id}`, { method: "PUT", body: { value: cell.value } }) }
      catch (e) { failed.push(`${permLabel(cell.id)?.label ?? cell.id}：${e instanceof ApiError && typeof e.detail === "string" ? e.detail : tr("请求失败，请重试")}`) }
    }
    await queries.invalidateQueries({ queryKey: ["permissions"] })
    void queries.invalidateQueries({ queryKey: ["me"] })
    return failed
  }
  return <PermissionsTable model={model} liveAudit={entries} onSave={save} />
}

function PermissionsTable({ model, liveAudit, onSave }: { model: Model; liveAudit?: AuditEntry[]; onSave?: (role: Role, cells: { id: string; value: Value }[]) => Promise<string[]> }) {
  const GROUPS = model.groups
  const ROLE_LABEL = model.roleLabel
  const changed = isChanged(model)
  const copy = () => copyOf(GROUPS)
  const live = !!onSave
  const [auditOpen, setAuditOpen] = useState(false)
  // Every group starts folded: the page opens as a list of what can be set.
  const [openGroups, setOpenGroups] = useState<GroupId[]>([])
  const { fresh } = useDemo()
  const [perms, setPerms] = useState(() => (!live && savedPermissions[fresh ? "fresh" : "demo"]) || copy())
  const [demoAudit, setAudit] = useState(() => savedAudits[fresh ? "fresh" : "demo"] ?? [])
  const audit = liveAudit ?? demoAudit
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState<Role | null>(null)
  // Live, core's grid is the truth: when it changes (after a save, or someone else's), the table
  // shows it, unless a column is being edited.
  const [seen, setSeen] = useState<Model | null>(model)
  if (seen !== model && live) { setSeen(model); if (!editing) setPerms(copy()) }
  const [before, setBefore] = useState(perms)
  const dirty = editing !== null && JSON.stringify(perms) !== JSON.stringify(before)
  const saveCount = editing ? GROUPS.reduce((n, g) => n + perms[g.id].filter((row, i) => before[g.id][i].v[editing] !== row.v[editing]).length, 0) : 0
  const guard = useDraftGuard(dirty)
  const cancel = () => guard.commit(() => { setPerms(before); setEditing(null) })
  // As every list page: segments over the table, 全部 and 已修改 (only what differs from the default).
  const [view, setView] = useState("all")
  const onlyCustom = view === "custom"

  const total = GROUPS.reduce((n, g) => n + perms[g.id].length, 0)
  const custom = GROUPS.reduce((n, g) => n + perms[g.id].filter((row) => ROLES.some((r) => changed(g.id, row, r))).length, 0)
  const visibleGroups = GROUPS.map((g) => ({ g, rows: onlyCustom ? perms[g.id].filter((row) => ROLES.some((r) => changed(g.id, row, r))) : perms[g.id] })).filter(({ rows }) => rows.length > 0)
  const startEdit = (r: Role) => { setBefore(perms); setEditing(r); setOpenGroups(GROUPS.map((g) => g.id)) }
  const done = () => {
    const r = editing!
    if (live) {
      const cells = GROUPS.flatMap((g) => perms[g.id].filter((row, i) => before[g.id][i].v[r] !== row.v[r]).map((row) => ({ id: row.id, value: row.v[r] })))
      if (!cells.length) { guard.commit(() => setEditing(null)); return toast(tr("没有改动"), { description: ROLE_LABEL[r] }) }
      setSaving(true)
      void onSave!(r, cells).then((failed) => {
        setSaving(false)
        // Show what core now holds: a refused cell goes back to its saved value.
        guard.commit(() => { setEditing(null); setSeen(null) })
        if (failed.length) toast.error(tr("有 {0} 处没有保存", [failed.length]), { description: failed.join("\n") })
        else toast(tr("已保存{0}的权限", [ROLE_LABEL[r]]), { description: tr("{0} 处改动，已记在「最近的改动」里。", [cells.length]) })
      })
      return
    }
    const changes = GROUPS.flatMap((g) => perms[g.id].filter((row, i) => before[g.id][i].v[r] !== row.v[r]).map((row) => ({ who: tr("陈思远"), what: tr("修改了 {0} · {1}", [ROLE_LABEL[r], row.label]), to: model.valueLabel(row, row.v[r]), at: tr("刚刚") })))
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
        <Button variant="outline" aria-expanded={auditOpen} onClick={() => setAuditOpen((v) => !v)} className="group/aud">
          <History data-icon="inline-start" />{tr("最近的改动")}<ChevronDown data-icon="inline-end" className="transition-transform group-aria-expanded/aud:rotate-180" />
        </Button>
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
      <div className="overflow-x-auto rounded-xl border">
        <Table className="min-w-[640px] table-fixed">
          <TableHeader className="bg-muted/50">
            <TableRow className="hover:bg-transparent">
              <TableHead className="h-10 w-[40%] pl-4">{tr("权限")}</TableHead>
              {ROLES.map((r) => (
                <TableHead key={r} className={cn("h-10 text-center", editing === r && "w-48")}>
                  <span className="inline-flex items-center gap-1">{ROLE_LABEL[r]}
                    {editing === r ? (
                      <span className="flex items-center gap-1"><Button variant="ghost" size="xs" disabled={saving} onClick={cancel}>{tr("取消")}</Button><Button size="xs" disabled={!dirty || saving} onClick={done}>{saveCount > 0 ? tr("保存 {0} 处", [saveCount]) : tr("保存")}</Button></span>
                    ) : (
                      <Button variant="ghost" size="icon-xs" disabled={editing !== null} aria-label={tr("编辑{0}的权限", [ROLE_LABEL[r]])} onClick={() => startEdit(r)}><Pencil /></Button>
                    )}
                  </span>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
            {visibleGroups.map(({ g, rows }, index) => {
              return <GroupRows key={g.id} g={g} model={model} rows={rows} last={index === visibleGroups.length - 1} open={openGroups.includes(g.id)} editing={editing} onChange={change(g.id)}
                onToggle={() => setOpenGroups((o) => (o.includes(g.id) ? o.filter((x) => x !== g.id) : [...o, g.id]))} />
            })}
        </Table>
      </div>
      )}

    </div>
  )
}
