import { useDraftGuard } from "@/components/draft-guard"
import { useUrlState } from "@/lib/url-state"
import { ActiveFilters, clampSearch, filterChips, IconTip, InlineEmpty, LIST_SECTION_TOGGLE, ListFilterSort, ListIcons, ListSearch, ListToolbar, NoMatch, PageEmpty, PagerBar, pageItems } from "@/components/page-table"
import { Check, ChevronDown, ChevronRight, CircleHelp, History, ListFilter, Lock, Search } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query"
import { Input } from "@/components/ui/input"
import { toast } from "@/lib/toast"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Collapsible, CollapsibleContent } from "@/components/ui/collapsible"
import { Skeleton, SkeletonGroup } from "@/components/ui/skeleton"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { HelpTip } from "@/components/help-tip"
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"
import { people as demoPeople, ROLE_LABEL, ROLES, type Role } from "@/data"
import type { PeopleView } from "@/lib/people"
import { permissionGroups, PERMISSION_VALUE_LABEL as VALUE_LABEL, type PermissionRow as Row, type PermissionValue as Value } from "@/permissions-data"
import { lang, tr } from "@/i18n"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { CircleAlert, RotateCw } from "lucide-react"
import { api, ApiError } from "@/lib/api"
import { whenExact } from "@/lib/time"
import { When, Written } from "@/components/when"
import { AUDIT_PAGE_SIZE, AUDIT_TYPES, type AuditPage, type PermissionsView } from "@/lib/permissions"
import { useSession } from "@/session"
import { ScrollBox } from "@/components/scroll-box"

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
  "mcp:tools": "启用 MCP 工具",
  "skills:write": "创建和编辑技能",
}
// The lowest step of any domain: a cell at it grants nothing (a ladder's lowest still allows,
// it only asks every time).
const allowed = (value: Value) => value !== "deny" && value !== "none"
// at is the time as the demo writes it; ts is core's stamp.
type AuditEntry = { who: string; what: string; to: string; at: string; ts?: string }
const savedAudits: Partial<Record<"demo", AuditEntry[]>> = {}
const savedPermissions: Partial<Record<"demo", Record<GroupId, Row[]>>> = {}

// What the table draws, from the demo's snapshot or from core: the groups and their rows (each
// row's v the values in effect), each cell's default, and the words for roles and values.
// The change log as core pages it: this page's entries, and the controls that ask for another.
type AuditLog = {
  entries: AuditEntry[]; total: number; page: number; pages: number; q: string; type: string; loading: boolean
  setQ: (q: string) => void; setType: (type: string) => void; setPage: (page: number) => void
}
type Headcount = { byRole: Partial<Record<Role, number>>; total: number }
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

function GroupRows({ g, rows, open, onToggle, unsaved, dirtyRoles, hover, onHover, onChange, last, model }: {
  g: Group
  last: boolean
  rows: Row[]
  open: boolean
  onToggle: () => void
  unsaved: (row: Row, r: Role) => boolean
  dirtyRoles: Role[]
  // The column under the pointer: a band from the head to the foot, crossing the hovered row.
  hover: Role | null
  onHover: (r: Role | null) => void
  onChange: (rowId: string, r: Role, v: Value) => void
  model: Model
}) {
  const [portalContainer] = useState<HTMLElement | null>(() => typeof document === "undefined" ? null : document.querySelector("main"))
  const VALUE_LABEL = { label: (row: Row, v: Value) => model.valueLabel(row, v) }
  const ROLE_LABEL = model.roleLabel
  const dot = (on: boolean) => on && <span aria-hidden="true" className="absolute top-1/2 -right-3 size-1.5 -translate-y-1/2 rounded-full bg-warning" />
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
      {rows.map((row) => (
        <TableRow key={row.id} className="h-11">
          <TableCell className="pl-0! sm:pl-6! max-sm:pb-0!">
            {/* One line: the name, then ? with what it does (and what its scopes mean). */}
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="min-w-0 leading-5 text-foreground max-sm:whitespace-normal sm:truncate">{row.label}</span>
              {(row.description || row.scopeHint) && (
                <HelpTip size="icon-xs" label={tr("关于「{0}」", [row.label])} side="right" contentClassName="max-w-72 px-3 py-2 text-left leading-5 whitespace-normal">
                  <div className="flex flex-col gap-1">
                    <p className="font-medium">{row.label}</p>
                    {row.description && <p className="text-background/80">{row.description}</p>}
                    {row.scopeHint && <p className="text-background/80">{row.scopeHint}</p>}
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
                      {unsaved(row, r) && <span aria-hidden="true" className="absolute top-1/2 -right-5.5 size-1.5 -translate-y-1/2 rounded-full bg-warning max-sm:top-0 max-sm:-right-0.5 max-sm:translate-y-0" />}
                    </span>
                  )
                ) : (
                  <span className="relative inline-flex">
                    <Checkbox checked={row.v[r] === "allow"} disabled={locked} onCheckedChange={(v) => onChange(row.id, r, v === true ? "allow" : "deny")} aria-label={name} className={cn("flex", locked && "disabled:cursor-default disabled:opacity-100 data-checked:border-muted-foreground/60 data-checked:bg-muted-foreground/60 dark:data-checked:bg-muted-foreground/60")} />
                    {dot(unsaved(row, r))}
                  </span>
                )}
              </TableCell>
            )
          })}
        </TableRow>
      ))}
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
          <Button variant="ghost" size="icon" aria-label={tr("最近的改动")} disabled><History /></Button>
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
  // The change log is core's to page, search and filter: every change is reachable, not the last 50.
  const [auditAsk, setAuditAsk] = useState({ q: "", type: "", page: 1 })
  const [auditTerm, setAuditTerm] = useState("")
  useEffect(() => {
    const timer = window.setTimeout(() => setAuditTerm(clampSearch(auditAsk.q.trim())), 250)
    return () => window.clearTimeout(timer)
  }, [auditAsk.q])
  const auditParams = new URLSearchParams({ limit: String(AUDIT_PAGE_SIZE), page: String(auditAsk.page) })
  if (auditTerm) auditParams.set("q", auditTerm)
  if (auditAsk.type) auditParams.set("type", auditAsk.type)
  const audit = useQuery({
    queryKey: ["permissions", "audit", auditParams.toString()],
    queryFn: () => api<AuditPage>(`/api/permissions/audit?${auditParams}`),
    enabled: live,
    placeholderData: keepPreviousData,
  })
  // Headcounts only: one row, with what each role holds across the whole workspace.
  const people = useQuery({ queryKey: ["people", "headcount"], queryFn: () => api<PeopleView>("/api/people?limit=1"), enabled: live })
  const model = useMemo(() => view.data ? liveModel(view.data) : null, [view.data])
  // Who holds each role, for the column heads and the save bar.
  const count = (rows: { role: string }[]) => rows.reduce<Partial<Record<Role, number>>>((n, p) => ({ ...n, [p.role]: (n[p.role as Role] ?? 0) + 1 }), {})
  const headcount: Headcount = live
    ? { byRole: people.data?.facets?.roles ?? {}, total: people.data?.counts.all ?? 0 }
    : { byRole: count(demoPeople), total: demoPeople.length }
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
  // Core's audit names people by id and actions by key: said here as who did what to whom.
  const short = (ref: string) => ref.includes("@") ? ref : tr("已移除的成员")
  const roleName = (v: string) => model.roleLabel[v as Role] ?? v
  const modelName = (v: string) => v === "deployment-default" ? tr("跟随默认") : v
  const STATUS: Record<string, string> = { active: tr("启用"), disabled: tr("停用"), invited: tr("已邀请") }
  const MODEL_USE: Record<string, string> = { "model.task": tr("任务"), "model.chat": tr("对话"), "model.automation": tr("自动化") }
  const change = (before: string, after: string, say: (v: string) => string) => before || after ? `${before ? say(before) : "—"} → ${after ? say(after) : "—"}` : ""
  const listDiff = (before: string, after: string) => {
    const a = new Set(before.split(",").map((x) => x.trim()).filter(Boolean)), b = new Set(after.split(",").map((x) => x.trim()).filter(Boolean))
    return [...[...b].filter((x) => !a.has(x)).map((x) => `+ ${x}`), ...[...a].filter((x) => !b.has(x)).map((x) => `− ${x}`)].join("  ")
  }
  const entries: AuditEntry[] = (audit.data?.entries ?? []).map((e) => {
    const row = permLabel(e.permission)
    const role = model.roleLabel[e.target as Role]
    const value = (v: string) => row ? model.valueLabel(row, v as Value) : v
    const whom = e.target_name || short(e.target)
    const [what, to] =
      row && role ? [tr("修改了 {0} · {1}", [role, row.label]), change(e.before, e.after, value)]
      : e.action === "user.role" ? [tr("修改了 {0} 的角色", [whom]), change(e.before, e.after, roleName)]
      : e.action === "user.status" ? [tr("修改了 {0} 的账号状态", [whom]), change(e.before, e.after, (v) => STATUS[v] ?? v)]
      : e.action === "user.invite" ? [tr("邀请了 {0}", [whom]), ""]
      : e.action === "user.provision" ? [tr("给 {0} 开通了账号", [whom]), ""]
      : MODEL_USE[e.action] ? [tr("修改了{0}的默认模型", [MODEL_USE[e.action]]), change(e.before, e.after, modelName)]
      : e.action.startsWith("pkg_allow") ? [tr("修改了可安装的软件包"), listDiff(e.before, e.after)]
      : [tr("修改了设置"), change(e.before, e.after, (v) => v)]
    return {
      who: e.actor_name || short(e.actor),
      what, to,
      at: whenExact(e.ts, e.ts),
      ts: e.ts,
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
  const auditPages = Math.max(1, Math.ceil((audit.data?.total ?? 0) / AUDIT_PAGE_SIZE))
  const auditLog: AuditLog = {
    entries, total: audit.data?.total ?? 0, page: Math.min(auditAsk.page, auditPages), pages: auditPages,
    q: auditAsk.q, type: auditAsk.type, loading: !audit.data,
    // A new search or type starts again at the first page.
    setQ: (q) => setAuditAsk((ask) => ({ ...ask, q, page: 1 })),
    setType: (type) => setAuditAsk((ask) => ({ ...ask, type, page: 1 })),
    setPage: (page) => setAuditAsk((ask) => ({ ...ask, page })),
  }
  return <PermissionsTable model={model} liveAudit={auditLog} onSave={save} headcount={headcount} />
}

function PermissionsTable({ model, liveAudit, onSave, headcount }: { model: Model; liveAudit?: AuditLog; onSave?: (role: Role, cells: { id: string; value: Value }[]) => Promise<string[]>; headcount: Headcount }) {
  const GROUPS = model.groups
  const ROLE_LABEL = model.roleLabel
  const changed = isChanged(model)
  const copy = () => copyOf(GROUPS)
  const live = !!onSave
  const [auditOpen, setAuditOpen] = useState(false)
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
  const [demoAudit, setAudit] = useState(() => savedAudits["demo"] ?? [])
  const audit = liveAudit?.entries ?? demoAudit
  const AUDIT_TYPE_LABEL: Record<string, string> = { grant: tr("权限"), member: tr("成员"), setting: tr("设置") }
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [hover, setHover] = useState<Role | null>(null)
  const unsavedCells = GROUPS.flatMap((g) => perms[g.id].flatMap((row, i) => ROLES.filter((r) => before[g.id]?.[i]?.v[r] !== row.v[r]).map((r) => ({ g: g.id, row, r }))))
  const dirty = unsavedCells.length > 0
  const dirtyRoles = ROLES.filter((r) => unsavedCells.some((c) => c.r === r))
  const unsaved = (row: Row, r: Role) => unsavedCells.some((c) => c.row.id === row.id && c.r === r)
  // Live, core's grid is the truth: when it changes (after a save, or someone else's), the table
  // shows it, unless cells are being edited.
  const [seen, setSeen] = useState<Model | null>(model)
  if (seen !== model && live) { setSeen(model); if (!dirty) { const next = copy(); setPerms(next); setBefore(next) } }
  const guard = useDraftGuard(dirty)
  const discard = () => guard.commit(() => setPerms(before))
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
  const affected = dirtyRoles.reduce((n, r) => n + (headcount.byRole[r] ?? 0), 0)
  const save = () => {
    if (live) {
      setSaving(true)
      void (async () => {
        const failed: string[] = []
        for (const r of dirtyRoles) failed.push(...await onSave!(r, unsavedCells.filter((c) => c.r === r).map((c) => ({ id: c.row.id, value: c.row.v[r] }))))
        setSaving(false)
        // Show what core now holds: a refused cell goes back to its saved value.
        guard.commit(() => { setBefore(perms); setSeen(null) })
        if (failed.length) toast.error(tr("有 {0} 处没有保存", [failed.length]), { description: failed.join("、") })
        else setSaved(true)
      })()
      return
    }
    const changes = unsavedCells.map((c) => ({ who: tr("陈思远"), what: tr("修改了 {0} · {1}", [ROLE_LABEL[c.r], c.row.label]), to: model.valueLabel(c.row, c.row.v[c.r]), at: whenExact(new Date().toISOString()) }))
    guard.commit(() => { savedPermissions["demo"] = perms; setBefore(perms) })
    setAudit((a) => { const next = [...changes.reverse(), ...a]; savedAudits["demo"] = next; return next })
    setSaved(true)
  }
  const change = (g: GroupId) => (rowId: string, r: Role, v: Value) =>
    setPerms((p) => ({ ...p, [g]: p[g].map((row) => (row.id === rowId ? { ...row, v: { ...row.v, [r]: v } } : row)) }))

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
                <IconTip label={tr("最近的改动")}>
                  <Button variant="ghost" size="icon" aria-label={tr("最近的改动")} aria-expanded={auditOpen} onClick={() => setAuditOpen((v) => !v)} className="aria-expanded:bg-foreground/10">
                    <History />
                  </Button>
                </IconTip>
              </ListIcons>
            </ListToolbar>
            <ActiveFilters items={filterChips(permMenus, permToggles)} onClearAll={() => clearFilters()} />
          </>
        )
      })()}

      <Collapsible open={auditOpen} className="data-[state=closed]:hidden">
        <CollapsibleContent>
          {/* Drawn as the table below it: the same pale block, a 40-tall title row, 40-tall lines. */}
          <div className="overflow-hidden rounded-xl border border-border bg-transparent">
            <div className="flex h-10 items-center px-4 text-sm font-medium">
              {tr("最近的改动")}
              {liveAudit && <div className="ml-4 flex min-w-0 items-center gap-1 font-normal">
                <div className="relative min-w-0">
                  <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input value={liveAudit.q} onChange={(e) => liveAudit.setQ(e.target.value)} aria-label={tr("搜索改动")} placeholder={tr("搜索操作人或内容")} className="h-7 w-48 pl-7 text-xs max-sm:w-28" />
                </div>
                {[["", tr("全部")], ...AUDIT_TYPES.map((t) => [t, AUDIT_TYPE_LABEL[t]])].map(([value, label]) => (
                  <Button key={value} variant="ghost" size="sm" aria-pressed={liveAudit.type === value} onClick={() => liveAudit.setType(value)} className="h-7 px-2 text-xs text-muted-foreground aria-pressed:bg-foreground/10 aria-pressed:text-foreground max-sm:hidden">{label}</Button>
                ))}
              </div>}
              <span className="ml-auto shrink-0 pl-2 text-xs font-normal text-muted-foreground tabular-nums">{tr("{0} 条", [liveAudit ? liveAudit.total : audit.length])}</span>
            </div>
            <ScrollBox className="max-h-[25rem] border-t">
            <ul className="divide-y">
              {!audit.length && !liveAudit?.loading && <li><InlineEmpty embedded>{liveAudit && (liveAudit.q.trim() || liveAudit.type) ? tr("没有符合条件的改动。") : tr("尚无权限变更记录。")}</InlineEmpty></li>}
              {audit.map((a, i) => (
                // One line: who did what, what it became, and when at the right.
                <li key={i} className="flex h-10 items-center gap-2 px-4 text-sm">
                  <span className="max-w-56 shrink-0 truncate text-foreground max-sm:max-w-20">{a.who}</span>
                  {/* What was done gives way first; what it became keeps its width as long as it can. */}
                  <span className="min-w-8 shrink-[9999] truncate text-muted-foreground" title={a.what}>{a.what}</span>
                  {a.to && <Badge variant="outline" className="max-w-[50%] min-w-0 shrink justify-start font-normal" title={a.to}><span className="truncate">{a.to}</span></Badge>}
                  <span className="ml-auto shrink-0 pl-2 text-xs text-muted-foreground">{a.ts ? <When value={a.ts} exact /> : <Written text={a.at} exact />}</span>
                </li>
              ))}
            </ul>
            </ScrollBox>
            {liveAudit && liveAudit.pages > 1 && <div className="border-t px-4 py-2">
              <PagerBar label={tr("第 {0} 页，共 {1} 条", [liveAudit.page, liveAudit.total])} pages={pageItems(liveAudit.page, liveAudit.pages, liveAudit.setPage)}
                previous={liveAudit.page > 1 ? () => liveAudit.setPage(liveAudit.page - 1) : undefined}
                next={liveAudit.page < liveAudit.pages ? () => liveAudit.setPage(liveAudit.page + 1) : undefined} />
            </div>}
          </div>
        </CollapsibleContent>
      </Collapsible>

      {emptyCustom ? (
        <PageEmpty compact title={tr("正在使用默认权限")} description={tr("切换到「全部」，展开分组后点击权限单元格即可修改。")} />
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
                  <span className="inline-flex items-center gap-1">{r === "owner" && <Lock aria-hidden="true" className="size-3.5 text-muted-foreground max-sm:hidden" />}{ROLE_LABEL[r]}</span>
                  {/* Who holds the role (on a phone, how many); an amber dot while the column has unsaved cells. */}
                  <span className="flex items-center justify-center gap-1.5 text-xs font-normal text-muted-foreground tabular-nums">
                    {dirtyRoles.includes(r) && <span aria-hidden="true" className="size-1.5 rounded-full bg-warning" />}<span className="max-sm:hidden">{tr("{0} 人", [headcount.byRole[r] ?? 0])}</span><span className="sm:hidden">{headcount.byRole[r] ?? 0}</span>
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
              return <GroupRows key={g.id} g={g} model={model} rows={rows} last={index === visibleGroups.length - 1} open={open} unsaved={unsaved} dirtyRoles={dirtyRoles} hover={hover} onHover={setHover} onChange={change(g.id)} onToggle={toggle} />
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

      {/* The legend: the locked column, and the unsaved dot while there is one. 已修改 lists only
          what differs from the defaults, so the owner's line is not said there. */}
      {(!onlyCustom || dirty) && (
        <p className="flex flex-wrap items-center gap-x-5 gap-y-1 px-1 text-sm text-muted-foreground">
          {!onlyCustom && <span className="inline-flex items-center gap-2"><Lock aria-hidden="true" className="size-4" />{tr("所有者始终拥有全部权限")}</span>}
          {dirty && <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="size-1.5 rounded-full bg-warning" />{tr("未保存的改动")}</span>}
        </p>
      )}

      {/* The save bar: floats at the foot while there are unsaved cells, as the sheet's footer.
          Sticky, so it sits over the table and settles under it at the page's end. */}
      {(dirty || saved) && (
        <div role="status" className="sticky bottom-4 z-20 flex items-center gap-3 rounded-2xl border bg-background px-4 py-3 sm:gap-4 sm:px-5">
          <div className="min-w-0 flex-1">
            {dirty ? (
              <>
                <div className="flex items-center gap-2 text-sm font-medium"><span aria-hidden="true" className="size-1.5 rounded-full bg-warning" />{tr("{0} 处未保存", [unsavedCells.length])}</div>
                <div className="truncate text-xs text-muted-foreground">{dirtyRoles.map((r) => ROLE_LABEL[r]).join("、")} · {tr("影响 {0} 人", [affected])}</div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-1.5 text-sm font-medium"><Check aria-hidden="true" className="size-4 text-success" />{tr("权限已保存")}</div>
                <div className="text-xs text-muted-foreground">{tr("已记在「最近的改动」里。")}</div>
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
