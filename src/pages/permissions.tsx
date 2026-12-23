import { useDraftGuard } from "@/components/draft-guard"
import { useUrlState } from "@/lib/url-state"
import { ActiveFilters, filterChips, IconTip, ListFilterSort, ListIcons, ListSearch, ListToolbar } from "@/components/list-toolbar"
import { LIST_SECTION_TOGGLE } from "@/components/page-table"
import { NoMatch, PageEmpty } from "@/components/list-states"
import { Check, ChevronDown, ChevronRight, CircleHelp, ListFilter, Lock, Search } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "@/lib/toast"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Skeleton, SkeletonGroup } from "@/components/ui/skeleton"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { HelpTip } from "@/components/help-tip"
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"
import { buildDemoAuditSeed, ME, people as demoPeople } from "@/demo"
import { ROLE_LABEL, ROLES, type Role } from "@/lib/domain-labels"
import type { PeopleView } from "@/lib/people"
import { permissionGroups, PERMISSION_VALUE_LABEL as VALUE_LABEL, type PermissionRow as Row, type PermissionValue as Value } from "@/permissions-data"
import { lang, tr } from "@/i18n"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { CircleAlert, RotateCw } from "lucide-react"
import { api, ApiError } from "@/lib/api"
import { whenExact } from "@/lib/time"
import type { PermissionsView } from "@/lib/permissions"
import { buildRequiresMap, resolvePermissionChange } from "@/lib/permission-deps"
import { appendDemoAuditEntries } from "@/lib/audit-log"
import { useSession } from "@/session"

// The console's permission table, drawn as the lists are: no block around it, lines the page's
// width. Its head names each role and who holds it (the owner's locked) and stays under the top
// bar while the page scrolls. The permissions sit in groups; a group is a 48-tall row with a
// keyboard-accessible disclosure button, its count, and what each role has.
// A permission is a 44-tall row, as the people list: its name, then ? with its description and what its scopes mean. A cell is a tick (a
// permission), a scope (无 · 本人 · 全部) or an ask level.
//
// Editing is in place: every cell is a control (a checkbox; a scope or ask level is its word,
// which opens a menu), except the owner's column, which is locked. An unsaved cell carries an
// amber dot and its column sits on a faint band; a bar floats at the foot counting the unsaved
// cells with 放弃 / 保存改动, and says 权限已保存 for a moment after. 已修改 counts the cells that
// differ from the default (its segment shows only the permissions that differ).
// Saving writes each cell and adds each change to 最近的改动.
type GroupId = string
type Group = { id: GroupId; title: string; hint?: string; rows: Row[] }
const SHORT_GROUP_LABELS: Partial<Record<GroupId, string>> = { agent: "对话中的操作" }
const SHORT_PERMISSION_LABELS: Partial<Record<string, string>> = {
  "mcp:install": "安装 MCP",
  "skills:write": "创建和编辑技能",
}
// The lowest step of any domain: a cell at it grants nothing (a ladder's lowest still allows,
// it only asks every time).
const allowed = (value: Value) => value !== "deny" && value !== "none"
const savedPermissions: Partial<Record<"demo", Record<GroupId, Row[]>>> = {}

// What the table draws, from the demo's snapshot or from core: the groups and their rows (each
// row's v the values in effect), each cell's default, and the words for roles and values.
type Headcount = Partial<Record<Role, number>> | null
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

// Names come from core (#1081); shortened labels keep the full core wording as their description.
function liveModel(view: PermissionsView): Model {
  const snapshot = new Map(permissionGroups.flatMap((g) => g.rows).map((row) => [row.id, row]))
  const labels = view.labels
  const order: string[] = []
  for (const row of view.permissions) if (!order.includes(row.group)) order.push(row.group)
  const rowOf = (row: PermissionsView["permissions"][number], values: Record<Role, Record<string, string>>): Row => {
    const snapshotRow = snapshot.get(row.id)
    const coreLabel = labels?.permissions[row.id]
    const shortLabel = SHORT_PERMISSION_LABELS[row.id]
    return {
      id: row.id,
      label: row.id === "integrations:read" ? tr("查看插件") : shortLabel !== undefined && coreLabel !== undefined ? tr(shortLabel) : coreLabel ?? snapshotRow?.label ?? row.id,
      description: shortLabel !== undefined && coreLabel !== undefined ? coreLabel : snapshotRow?.description ?? "",
      scopeHint: snapshotRow?.scopeHint,
      scoped: row.select,
      choices: row.choices as Value[],
      v: Object.fromEntries(ROLES.map((r) => [r, (values[r]?.[row.id] ?? row.choices[0]) as Value])) as Record<Role, Value>,
      prefix: row.prefix,
      requires: row.requires,
    }
  }
  const group = (values: Record<Role, Record<string, string>>) => order.map((id) => {
    const coreTitle = labels?.groups[id]
    const shortTitle = SHORT_GROUP_LABELS[id]
    return {
      id,
      title: id === "integrations" ? tr("插件") : shortTitle !== undefined && coreTitle !== undefined ? tr(shortTitle) : coreTitle ?? id,
      hint: id === "agent" && coreTitle !== undefined ? coreTitle : undefined,
      rows: view.permissions.filter((row) => row.group === id).map((row) => rowOf(row, values)),
    }
  })
  return {
    groups: group(view.matrix),
    defaults: Object.fromEntries(group(view.seeds).map((g) => [g.id, g.rows])),
    roleLabel: ROLE_LABEL,
    valueLabel: (row, value) => labels?.choices[`${row.prefix ?? ""}${value}`] ?? VALUE_LABEL[value] ?? value,
  }
}

// On a phone a permission is two lines: its name across the page, then the four roles' answers
// under the role names, each a quarter of the page and on one line (ask every time fits there;
// beside a name it folded to three). The rows are grids and the role names stay under the top bar.
const PHONE_TABLE = "max-sm:block max-sm:[&_thead]:block max-sm:[&_thead]:bg-background max-sm:[&_tbody:not([hidden])]:block max-sm:[&_tr]:grid max-sm:[&_tr]:h-auto max-sm:[&_tr]:grid-cols-4 max-sm:[&_tr]:items-center max-sm:[&_td:first-child]:col-span-4 max-sm:[&_td]:whitespace-nowrap"

const UNSAVED_DOT = "size-1.5 shrink-0 rounded-full bg-info-border"

function GroupRows({ g, rows, open, onToggle, unsaved, linked, dirtyRoles, hover, onHover, onChange, last, model, requiresOf, dependentsOf }: {
  g: Group
  last: boolean
  rows: Row[]
  open: boolean
  onToggle: () => void
  unsaved: (row: Row, r: Role) => boolean
  linked: (row: Row, r: Role) => boolean
  dirtyRoles: Role[]
  // The column under the pointer: a band from the head to the foot, crossing the hovered row.
  hover: Role | null
  onHover: (r: Role | null) => void
  onChange: (rowId: string, r: Role, v: Value) => void
  model: Model
  requiresOf: (rowId: string) => string[]
  dependentsOf: (rowId: string) => string[]
}) {
  const [portalContainer] = useState<HTMLElement | null>(() => typeof document === "undefined" ? null : document.querySelector("main"))
  const VALUE_LABEL = { label: (row: Row, v: Value) => model.valueLabel(row, v) }
  const ROLE_LABEL = model.roleLabel
  const dot = (on: boolean, isLinked: boolean) => on && (
    <span
      aria-hidden="true"
      title={isLinked ? tr("依赖联动修改（未保存）") : tr("未保存的改动")}
      className={cn("absolute top-1/2 -right-3 -translate-y-1/2", UNSAVED_DOT)}
    />
  )
  return (
    <>
      <TableBody className={last && !open ? "[&_tr:last-child]:border-b-0" : "[&_tr:last-child]:border-b"}>
      <TableRow className="h-12 hover:bg-transparent has-aria-expanded:bg-transparent">
        <TableCell className="pl-0! font-medium text-foreground max-sm:pb-0!">
          <div className="flex min-w-0 items-center gap-1">
            <Button id={`permission-trigger-${g.id}`} variant="ghost" className={cn(LIST_SECTION_TOGGLE, "whitespace-normal")} aria-expanded={open} aria-controls={`permission-group-${g.id}`} onClick={onToggle}>
              <span>{g.title}</span><span className="text-xs font-normal text-muted-foreground tabular-nums">{rows.length}</span>
              <ChevronRight aria-hidden="true" className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-90")} />
            </Button>
            {g.hint && <HelpTip size="icon-xs" label={tr("关于「{0}」", [g.title])} side="right" contentClassName="max-w-72 px-3 py-2 text-left leading-5 whitespace-normal">{g.hint}</HelpTip>}
          </div>
        </TableCell>
        {ROLES.map((r) => <TableCell key={r} onMouseEnter={() => onHover(r)} onMouseLeave={() => onHover(null)} className={cn("text-center text-muted-foreground tabular-nums", hover === r && "bg-foreground/[0.03]")}>{rows.filter((x) => allowed(x.v[r])).length}/{rows.length}</TableCell>)}
      </TableRow>
      </TableBody>
      <TableBody className={last ? undefined : "[&_tr:last-child]:border-b"} id={`permission-group-${g.id}`} aria-labelledby={`permission-trigger-${g.id}`} hidden={!open}>
      {rows.map((row) => {
        const prereqs = requiresOf(row.id)
        const deps = dependentsOf(row.id)
        return (
        <TableRow key={row.id} className="h-11">
          <TableCell className="pl-0! sm:pl-6! max-sm:pb-0!">
            {/* One line: the name, then ? with what it does (and what its scopes mean). */}
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="min-w-0 leading-5 text-foreground max-sm:whitespace-normal sm:truncate">{row.label}</span>
              {(row.description || row.scopeHint || prereqs.length > 0 || deps.length > 0) && (
                <HelpTip size="icon-xs" label={tr("关于「{0}」", [row.label])} side="right" contentClassName="max-w-72 px-3 py-2 text-left leading-5 whitespace-normal">
                  <div className="flex flex-col gap-1">
                    <p className="font-medium">{row.label}</p>
                    {row.description && <p className="text-background/80">{row.description}</p>}
                    {row.scopeHint && <p className="text-background/80">{row.scopeHint}</p>}
                    {prereqs.length > 0 && <p className="text-background/70">{tr("前置权限：{0}", [prereqs.join("、")])}</p>}
                    {deps.length > 0 && <p className="text-background/70">{tr("依赖此项：{0}", [deps.join("、")])}</p>}
                  </div>
                </HelpTip>
              )}
            </span>
          </TableCell>
          {ROLES.map((r) => {
            const locked = r === "owner"
            const name = `${ROLE_LABEL[r]} · ${row.label}`
            return (
              <TableCell key={r} onMouseEnter={() => onHover(r)} onMouseLeave={() => onHover(null)} className={cn("px-1 text-center leading-5 max-sm:px-0!", (dirtyRoles.includes(r) || hover === r) && "bg-foreground/[0.03]")}>
                {row.scoped ? (
                  locked ? <span className="inline-flex h-6 items-center text-xs text-muted-foreground max-sm:text-[11px]">{VALUE_LABEL.label(row, row.v[r])}</span> : (
                    <span className="relative inline-flex max-w-full">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          {/* The chevron sits outside the flow, so the word stays centred in its cell. On a
                              phone the cell is narrower than its longest value: the value wraps between
                              words there, and the chevron (hover's) is not drawn. */}
                          <Button variant="ghost" size="xs" aria-label={`${name} · ${VALUE_LABEL.label(row, row.v[r])}`} className="group/cell relative h-6 px-1.5 text-xs font-normal hover:bg-transparent aria-expanded:bg-transparent max-sm:px-0 max-sm:text-[11px]">
                            {VALUE_LABEL.label(row, row.v[r])}<ChevronDown aria-hidden="true" className="absolute top-1/2 -right-2.5 size-3 -translate-y-1/2 text-muted-foreground opacity-0 transition-opacity group-hover/cell:opacity-100 group-focus-visible/cell:opacity-100 group-aria-expanded/cell:opacity-100 max-sm:hidden" />
                          </Button>
                        </DropdownMenuTrigger>
                        {/* As wide as its longest choice, so none wraps under a narrow cell. */}
                        <DropdownMenuContent align="end" portalContainer={portalContainer} className="w-max max-w-[calc(100vw-2rem)]">
                          <DropdownMenuRadioGroup value={row.v[r]} onValueChange={(v) => onChange(row.id, r, v as Value)}>
                            {row.choices.map((value) => <DropdownMenuRadioItem key={value} value={value}>{VALUE_LABEL.label(row, value)}</DropdownMenuRadioItem>)}
                          </DropdownMenuRadioGroup>
                        </DropdownMenuContent>
                      </DropdownMenu>
                      {unsaved(row, r) && (
                        <span
                          aria-hidden="true"
                          title={linked(row, r) ? tr("依赖联动修改（未保存）") : tr("未保存的改动")}
                          className={cn("absolute top-1/2 -right-4.5 -translate-y-1/2 max-sm:top-0 max-sm:-right-0.5 max-sm:translate-y-0", UNSAVED_DOT)}
                        />
                      )}
                    </span>
                  )
                ) : (
                  <span className="relative inline-flex">
                    <Checkbox checked={row.v[r] === "allow"} disabled={locked} onCheckedChange={(v) => onChange(row.id, r, v === true ? "allow" : "deny")} aria-label={name} className={cn("flex", locked && "disabled:cursor-default disabled:opacity-100 data-checked:border-muted-foreground/60 data-checked:bg-muted-foreground/60 dark:data-checked:bg-muted-foreground/60")} />
                    {dot(unsaved(row, r), linked(row, r))}
                  </span>
                )}
              </TableCell>
            )
          })}
        </TableRow>
        )
      })}
      </TableBody>
    </>
  )
}

function PermissionsSkeleton() {
  const groupWidths = ["w-16", "w-24", "w-20"]
  return (
    <div className="flex flex-col gap-4">
      <ListToolbar>
        <ListIcons>
          <Button variant="ghost" size="icon" aria-label={tr("搜索权限")} disabled><Search /></Button>
          <Button variant="ghost" size="icon" aria-label={tr("筛选和排序")} disabled><ListFilter /></Button>
          <Button variant="ghost" size="icon" aria-label={tr("使用说明")} disabled><CircleHelp /></Button>
        </ListIcons>
      </ListToolbar>
      <SkeletonGroup aria-label={tr("加载中")} className="flex flex-col gap-4">
        <div className="min-w-0">
          <div className="grid grid-cols-[40%_repeat(4,minmax(0,1fr))] max-sm:grid-cols-4">
            <div className="py-2 max-sm:hidden" />
            {ROLES.map((role) => (
              <div key={role} className="flex flex-col items-center gap-3 py-2">
                <Skeleton className="h-3.5 w-10" />
                <Skeleton className="h-3 w-8" />
              </div>
            ))}
          </div>
          {groupWidths.map((width, i) => (
            <div key={i} className="grid min-h-[52.5px] grid-cols-[40%_repeat(4,minmax(0,1fr))] items-center max-sm:h-auto max-sm:grid-cols-4">
              <div className="flex min-w-0 items-center gap-2.5 max-sm:col-span-4 max-sm:min-h-11 max-sm:pt-2 max-sm:pb-0">
                <Skeleton className={cn("h-3.5", width)} />
                <Skeleton className="h-3 w-3 shrink-0" />
                <Skeleton className="size-4 shrink-0 rounded-sm" />
              </div>
              {ROLES.map((role) => (
                <div key={role} className="flex min-h-9 items-center justify-center">
                  <Skeleton className="h-3.5 w-10" />
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="flex items-center gap-2 px-1">
          <Skeleton className="size-4 shrink-0" />
          <Skeleton className="h-3.5 w-36" />
        </div>
      </SkeletonGroup>
    </div>
  )
}

export function PermissionsPage() {
  const { live } = useSession()
  const queries = useQueryClient()
  const view = useQuery({ queryKey: ["permissions", lang], queryFn: () => api<PermissionsView>(`/api/permissions?lang=${lang}`), enabled: live })
  // Headcounts only: one row, with what each role holds across the whole workspace.
  const people = useQuery({ queryKey: ["people", "headcount"], queryFn: () => api<PeopleView>("/api/people?limit=1"), enabled: live })
  const model = useMemo(() => view.data ? liveModel(view.data) : null, [view.data])
  // Who holds each role, for the column heads and the save bar.
  const count = (rows: { role: string }[]) => rows.reduce<Partial<Record<Role, number>>>((n, p) => ({ ...n, [p.role]: (n[p.role as Role] ?? 0) + 1 }), {})
  const headcount: Headcount = live
    ? people.data && !people.isError ? (people.data.facets?.roles ?? null) : null
    : count(demoPeople)
  if (!live) return <PermissionsTable model={demoModel} headcount={headcount} />
  if (view.error) return (
    <Alert variant="destructive">
      <CircleAlert />
      <AlertTitle>{tr("权限加载失败")}</AlertTitle>
      <AlertDescription>{view.error instanceof ApiError && typeof view.error.detail === "string" ? view.error.detail : tr("请求失败，请重试")}</AlertDescription>
      <Button variant="outline" size="sm" className="col-start-2 mt-2 w-fit" onClick={() => void view.refetch()}><RotateCw data-icon="inline-start" />{tr("重试")}</Button>
    </Alert>
  )
  if (!model) return <PermissionsSkeleton />
  const permLabel = (id: string) => model.groups.flatMap((g) => g.rows).find((row) => row.id === id)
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
  return (
    <>
      {people.isError && (
        <div role="status" className="mb-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {tr("暂时无法获取成员人数")}
          <Button size="sm" variant="outline" onClick={() => void people.refetch()} disabled={people.isFetching}>{tr("重试")}</Button>
        </div>
      )}
      <PermissionsTable model={model} onSave={save} headcount={headcount} />
    </>
  )
}

function PermissionsTable({ model, onSave, headcount }: { model: Model; onSave?: (role: Role, cells: { id: string; value: Value }[]) => Promise<string[]>; headcount: Headcount }) {
  const GROUPS = model.groups
  const ROLE_LABEL = model.roleLabel
  const changed = isChanged(model)
  const copy = () => copyOf(GROUPS)
  const live = !!onSave
  // Every group starts folded: the page opens as a list of what can be set.
  const [openGroups, setOpenGroups] = useState<GroupId[]>([])
  const [q, setQ] = useUrlState("q", "")
  const [storedGroup, setStoredGroup] = useUrlState("group", "")
  const storedGroupIds = storedGroup.split(",").map((id) => id.trim()).filter(Boolean)
  const selectedGroups = GROUPS.filter((g) => storedGroupIds.includes(g.id)).map((g) => g.id)
  const groupSelection = selectedGroups.join(",")
  const [closedDuringSearch, setClosedDuringSearch] = useState<GroupId[]>([])
  const [closedByGroupFilter, setClosedByGroupFilter] = useState<GroupId[]>([])
  const [perms, setPerms] = useState(() => (!live && savedPermissions["demo"]) || copy())
  // What is saved; perms differs from it while there are unsaved cells.
  const [before, setBefore] = useState(perms)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [linkedCells, setLinkedCells] = useState<Set<string>>(() => new Set())
  const [hover, setHover] = useState<Role | null>(null)
  const unsavedCells = GROUPS.flatMap((g) => perms[g.id].flatMap((row, i) => ROLES.filter((r) => before[g.id]?.[i]?.v[r] !== row.v[r]).map((r) => ({ g: g.id, row, r }))))
  const dirty = unsavedCells.length > 0
  const dirtyRoles = ROLES.filter((r) => unsavedCells.some((c) => c.r === r))
  const unsaved = (row: Row, r: Role) => unsavedCells.some((c) => c.row.id === row.id && c.r === r)
  const linked = (row: Row, r: Role) => linkedCells.has(`${r}:${row.id}`)
  // Live, core's grid is the truth: when it changes (after a save, or someone else's), the table
  // shows it, unless cells are being edited.
  const [seen, setSeen] = useState<Model | null>(model)
  if (seen !== model && live) { setSeen(model); if (!dirty) { const next = copy(); setPerms(next); setBefore(next) } }
  const guard = useDraftGuard(dirty)
  const discard = () => guard.commit(() => { setPerms(before); setLinkedCells(new Set()) })
  // 权限已保存 stays a moment, then the bar goes.
  useEffect(() => { if (!saved) return; const t = setTimeout(() => setSaved(false), 2200); return () => clearTimeout(t) }, [saved])
  // As every list page: segments over the table, 全部 and 已修改 (only what differs from the default).
  const [view, setView] = useUrlState("view", "all")
  const onlyCustom = view === "custom"
  const setOnlyCustom = (checked: boolean) => {
    setView(checked ? "custom" : "all")
    if (checked) {
      setOpenGroups(GROUPS.map((g) => g.id))
      setClosedDuringSearch([])
      setClosedByGroupFilter([])
    }
  }
  const query = q.trim().toLowerCase()
  const searching = !!query
  const updateQuery = (next: string) => { setQ(next); setClosedDuringSearch([]) }
  useEffect(() => { if (storedGroup !== groupSelection) setStoredGroup(groupSelection) }, [GROUPS, groupSelection, setStoredGroup, storedGroup])
  const chooseGroups = (next: string[]) => {
    const selected = GROUPS.filter((g) => next.includes(g.id)).map((g) => g.id)
    setStoredGroup(selected.join(","))
    setClosedByGroupFilter([])
    setClosedDuringSearch((closed) => closed.filter((id) => !selected.includes(id)))
  }
  const clearFilters = (clearSearch = false) => {
    chooseGroups([])
    setOnlyCustom(false)
    if (clearSearch) updateQuery("")
  }

  const custom = GROUPS.reduce((n, g) => n + perms[g.id].filter((row) => ROLES.some((r) => changed(g.id, row, r))).length, 0)
  const visibleGroups = GROUPS
    .filter((g) => selectedGroups.length === 0 || selectedGroups.includes(g.id))
    .map((g) => {
      const groupMatches = searching && g.title.toLowerCase().includes(query)
      const rows = (onlyCustom ? perms[g.id].filter((row) => ROLES.some((r) => changed(g.id, row, r))) : perms[g.id])
        .filter((row) => !searching || groupMatches || `${row.label} ${row.description}`.toLowerCase().includes(query))
      return { g, rows }
    })
    .filter(({ rows }) => rows.length > 0)
  const emptyCustom = onlyCustom && !custom && !dirty && !searching && selectedGroups.length === 0
  const noMatch = visibleGroups.length === 0 && (searching || selectedGroups.length > 0)
  const affected = headcount ? dirtyRoles.reduce((n, r) => n + (headcount[r] ?? 0), 0) : null
  const save = () => {
    if (live) {
      setSaving(true)
      void (async () => {
        const failed: string[] = []
        for (const r of dirtyRoles) failed.push(...await onSave!(r, unsavedCells.filter((c) => c.r === r).map((c) => ({ id: c.row.id, value: c.row.v[r] }))))
        setSaving(false)
        // Show what core now holds: a refused cell goes back to its saved value.
        guard.commit(() => { setBefore(perms); setLinkedCells(new Set()); setSeen(null) })
        if (failed.length) toast.error(tr("有 {0} 处没有保存", [failed.length]), { description: failed.join("、") })
        else setSaved(true)
      })()
      return
    }
    const ts = new Date().toISOString()
    const changes = unsavedCells.map((c, idx) => {
      const prevRow = before[c.g]?.find((row) => row.id === c.row.id)
      const prevVal = prevRow ? model.valueLabel(c.row, prevRow.v[c.r]) : "—"
      const nextVal = model.valueLabel(c.row, c.row.v[c.r])
      return {
        id: `demo-save-${ts}-${idx}`,
        category: "permission" as const,
        who: ME.user.name ?? "",
        what: tr("修改了 {0} · {1}", [ROLE_LABEL[c.r], c.row.label]),
        to: `${prevVal} → ${nextVal}`,
        at: whenExact(ts, ts),
        ts,
      }
    })
    guard.commit(() => { savedPermissions["demo"] = perms; setBefore(perms); setLinkedCells(new Set()) })
    appendDemoAuditEntries(changes.reverse(), buildDemoAuditSeed)
    setSaved(true)
  }
  const allRows = useMemo(() => GROUPS.flatMap((g) => perms[g.id] ?? []), [GROUPS, perms])
  const requiresMap = useMemo(() => buildRequiresMap(allRows), [allRows])
  const dependentsMap = useMemo(() => {
    const out: Record<string, string[]> = {}
    for (const [dep, reqs] of Object.entries(requiresMap)) {
      for (const req of reqs) (out[req] ??= []).push(dep)
    }
    return out
  }, [requiresMap])
  const labelById = useMemo(() => new Map(allRows.map((row) => [row.id, row.label])), [allRows])
  const requiresOf = (rowId: string) => (requiresMap[rowId] ?? []).map((id) => labelById.get(id) ?? id)
  const dependentsOf = (rowId: string) => (dependentsMap[rowId] ?? []).map((id) => labelById.get(id) ?? id)

  const change = (rowId: string, r: Role, v: Value) => {
    const { updates, autoEnabled, autoAdjusted } = resolvePermissionChange(allRows, r, rowId, v, requiresMap)
    if (Object.keys(updates).length === 0) return
    setPerms((p) => {
      const next: Record<GroupId, Row[]> = { ...p }
      for (const g of GROUPS) {
        const list = p[g.id]
        if (list.some((row) => updates[row.id] !== undefined)) {
          next[g.id] = list.map((row) =>
            updates[row.id] !== undefined ? { ...row, v: { ...row.v, [r]: updates[row.id] as Value } } : row
          )
        }
      }
      return next
    })
    setLinkedCells((prev) => {
      const next = new Set(prev)
      next.delete(`${r}:${rowId}`)
      for (const id of [...autoEnabled, ...autoAdjusted]) next.add(`${r}:${id}`)
      return next
    })
    if (autoEnabled.length) {
      const names = autoEnabled.map((id) => labelById.get(id) ?? id).join("、")
      toast.info(tr("保存后，「{0}」的权限范围也会扩大。", [names]))
    } else if (autoAdjusted.length) {
      const names = autoAdjusted.map((id) => labelById.get(id) ?? id).join("、")
      toast.info(tr("保存后，「{0}」的权限范围也会缩小。", [names]))
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {(() => {
        const permMenus = [{
          label: tr("分组"),
          values: selectedGroups,
          options: GROUPS.map((g) => ({ value: g.id, label: g.title, count: perms[g.id].length })),
          onValuesChange: chooseGroups,
          isDefault: selectedGroups.length === 0,
        }]
        const permToggles = [{ label: tr("已修改|筛选"), checked: onlyCustom, onCheckedChange: setOnlyCustom }]
        return (
          <>
            <ListToolbar>
              <ListIcons>
                <ListSearch value={q} onChange={updateQuery} label={tr("搜索权限")} />
                <ListFilterSort
                  menus={permMenus}
                  toggles={permToggles}
                  onClear={() => clearFilters()}
                />
                <HelpTip label={tr("使用说明")} side="bottom" align="end" collisionPadding={16} contentClassName="w-72 max-w-[calc(100vw-2rem)] flex-col items-start gap-1 px-3 py-2 text-left leading-5 whitespace-normal">
                  <div className="flex flex-col gap-1">
                    <p className="font-medium">{tr("使用说明")}</p>
                    <p className="text-background/80">{tr("展开权限分组，点击权限单元格即可修改，完成后点击底部「保存改动」。所有者的权限固定。「已修改」仅显示与默认配置不同的权限项。")}</p>
                  </div>
                </HelpTip>
              </ListIcons>
            </ListToolbar>
            <ActiveFilters items={filterChips(permMenus, permToggles)} onClearAll={() => clearFilters()} />
          </>
        )
      })()}

      {emptyCustom ? (
        <PageEmpty compact title={tr("正在使用默认权限")} description={tr("关闭「已修改」筛选即可查看所有权限。")} />
      ) : (
      // No block around it, as the lists: lines the page's width. The roles stay under the top
      // bar while the page scrolls, so a column can be told from the next one far down.
      <div>
        <table className={cn("w-full table-fixed text-sm max-sm:[&_td]:px-1 max-sm:[&_th]:px-0", PHONE_TABLE)}>
          <TableHeader className="[&_th]:sticky [&_th]:top-14 [&_th]:z-[5] [&_th]:bg-background [&_th]:shadow-[inset_0_-1px_0_var(--border)] [&_tr]:border-0 max-sm:sticky max-sm:top-14 max-sm:z-[5]">
            <TableRow className="hover:bg-transparent">
              <TableHead className="h-auto w-[40%] py-2 max-sm:hidden"><span className="sr-only">{tr("权限")}</span></TableHead>
              {ROLES.map((r) => (
                <TableHead key={r} onMouseEnter={() => setHover(r)} onMouseLeave={() => setHover(null)} className={cn("h-auto py-2 text-center align-middle max-sm:text-[11px]", (dirtyRoles.includes(r) || hover === r) && "bg-[image:linear-gradient(var(--muted),var(--muted))]")}>
                  {r === "owner" ? (
                    <IconTip label={tr("所有者始终拥有全部权限")}>
                      <span className="inline-flex cursor-default items-center gap-1"><Lock aria-hidden="true" className="size-3.5 text-muted-foreground max-sm:hidden" />{ROLE_LABEL[r]}</span>
                    </IconTip>
                  ) : (
                    <span className="inline-flex items-center gap-1">{ROLE_LABEL[r]}</span>
                  )}
                  {/* Who holds the role (on a phone, how many); a blue dot while the column has unsaved cells. */}
                  <span className="flex items-center justify-center gap-1.5 text-xs font-normal text-muted-foreground tabular-nums">
                    {dirtyRoles.includes(r) && <span aria-hidden="true" className={UNSAVED_DOT} />}
                    {headcount ? <><span className="max-sm:hidden">{tr("{0} 人", [headcount[r] ?? 0])}</span><span className="sm:hidden">{headcount[r] ?? 0}</span></> : "—"}
                  </span>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
            {visibleGroups.map(({ g, rows }, index) => {
              const open = searching
                ? !closedDuringSearch.includes(g.id)
                : selectedGroups.length > 0
                  ? !closedByGroupFilter.includes(g.id)
                  : openGroups.includes(g.id)
              const toggle = () => {
                if (searching) setClosedDuringSearch((closed) => closed.includes(g.id) ? closed.filter((id) => id !== g.id) : [...closed, g.id])
                else if (selectedGroups.length > 0) setClosedByGroupFilter((closed) => closed.includes(g.id) ? closed.filter((id) => id !== g.id) : [...closed, g.id])
                else setOpenGroups((groups) => groups.includes(g.id) ? groups.filter((id) => id !== g.id) : [...groups, g.id])
              }
              return <GroupRows key={g.id} g={g} model={model} rows={rows} last={index === visibleGroups.length - 1} open={open} unsaved={unsaved} linked={linked} dirtyRoles={dirtyRoles} hover={hover} onHover={setHover} onChange={change} onToggle={toggle} requiresOf={requiresOf} dependentsOf={dependentsOf} />
            })}
        </table>
        {noMatch && (
          <NoMatch className="flex flex-col items-center gap-3">
            <span>{searching ? tr("没有与「{0}」匹配的权限", [q.trim()]) : tr("没有符合筛选条件的权限")}</span>
            <Button variant="secondary" size="sm" onClick={() => clearFilters(true)}>{tr("清除筛选")}</Button>
          </NoMatch>
        )}
      </div>
      )}

      {/* The save bar: floats at the foot while there are unsaved cells, as the sheet's footer.
          Sticky, so it sits over the table and settles under it at the page's end. */}
      {(dirty || saved) && (
        <div role="status" className="sticky bottom-4 z-20 flex items-center gap-3 rounded-2xl border bg-background px-4 py-3 sm:gap-4 sm:px-5">
          <div className="min-w-0 flex-1">
            {dirty ? (
              <>
                <div className="flex items-center gap-2 text-sm font-medium"><span aria-hidden="true" className={UNSAVED_DOT} />{tr("{0} 处未保存", [unsavedCells.length])}</div>
                <div className="truncate text-xs text-muted-foreground">{dirtyRoles.map((r) => ROLE_LABEL[r]).join("、")} · {affected === null ? tr("影响人数未知") : tr("影响 {0} 人", [affected])}</div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-1.5 text-sm font-medium"><Check aria-hidden="true" className="size-4 text-success" />{tr("权限已保存")}</div>
                <div className="text-xs text-muted-foreground">{tr("已记入「审计日志」。")}</div>
              </>
            )}
          </div>
          <Button variant="ghost" disabled={saving || !dirty} onClick={discard}>{tr("放弃修改")}</Button>
          <Button disabled={saving || !dirty} onClick={save}>
            {saving ? <Spinner aria-hidden="true" /> : !dirty && <Check aria-hidden="true" />}{saving ? tr("保存中…") : dirty ? tr("保存改动") : tr("已保存")}
          </Button>
        </div>
      )}
    </div>
  )
}
