import { useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { CircleAlert, Lock, Package, RotateCw, Settings, Sparkles, Users } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  ActiveFilters,
  FillerRows,
  IconTip,
  ListFilterSort,
  ListIcons,
  ListSearch,
  ListSkeleton,
  ListTable,
  ListToolbar,
  MAIN_LIST_PAGE_SIZE,
  NoMatch,
  PageEmpty,
  RUN_FIT,
  RUN_REST,
  RUN_TABLE,
  TablePager,
  filterChips,
  useListTools,
  usePaged,
} from "@/components/page-table"
import { StatusBadge, type Tone } from "@/components/status"
import { When, Written } from "@/components/when"
import { ROLE_LABEL, type Role } from "@/lib/domain-labels"
import { lang, tr } from "@/i18n"
import { api, ApiError } from "@/lib/api"
import {
  type AuditCategory,
  type AuditDirectoryState,
  type AuditItem,
  classifyAuditAction,
  getDemoAuditEntries,
  humanizeModelId,
  resolveAuditPerson,
} from "@/lib/audit-log"
import type { PeopleView } from "@/lib/people"
import type { AuditEntry as CoreAudit, PermissionsView } from "@/lib/permissions"
import { whenExact } from "@/lib/time"
import { cn } from "@/lib/utils"
import { permissionGroups, PERMISSION_VALUE_LABEL as VALUE_LABEL, type PermissionValue as Value } from "@/permissions-data"
import { useSession } from "@/session"

const CATEGORY_ORDER: AuditCategory[] = ["permission", "member", "model", "package", "setting"]

const CATEGORY_META: Record<AuditCategory, { label: string; tone: Tone; icon: typeof Lock }> = {
  permission: { label: tr("权限"), tone: "info", icon: Lock },
  member: { label: tr("成员"), tone: "ok", icon: Users },
  model: { label: tr("模型"), tone: "idle", icon: Sparkles },
  package: { label: tr("软件包"), tone: "idle", icon: Package },
  setting: { label: tr("设置"), tone: "idle", icon: Settings },
}

const SHORT_PERMISSION_LABELS: Partial<Record<string, string>> = {
  "mcp:install": "安装 MCP",
  "skills:write": "创建和编辑技能",
}

export function buildDemoAuditSeed(): AuditItem[] {
  const now = Date.now()
  const minsAgo = (m: number) => new Date(now - m * 60_000).toISOString()
  const make = (offset: number, category: AuditCategory, who: string, what: string, to: string): AuditItem => {
    const ts = minsAgo(offset)
    return { id: `demo-${offset}`, category, who, what, to, ts, at: whenExact(ts, ts) }
  }
  return [
    make(18, "permission", tr("陈思远"), tr("修改了 {0} · {1}", [ROLE_LABEL.member, tr("连接和配置")]), `${tr("不允许")} → ${tr("允许")}`),
    make(18, "permission", tr("陈思远"), tr("修改了 {0} · {1}", [ROLE_LABEL.member, tr("查看插件")]), `${tr("不允许")} → ${tr("允许")}`),
    make(75, "member", tr("林嘉禾"), tr("修改了 {0} 的角色", [tr("周予安")]), `${ROLE_LABEL.viewer} → ${ROLE_LABEL.member}`),
    make(140, "model", tr("陈思远"), tr("修改了{0}的默认模型", [tr("对话")]), `GPT-5.1 → Claude Sonnet 4.6`),
    make(260, "member", tr("林嘉禾"), tr("邀请了 {0}", ["alex@acme.io"]), ""),
    make(420, "package", tr("陈思远"), tr("修改了可安装的软件包"), "+ pdfplumber  − xlsx"),
    make(690, "permission", tr("陈思远"), tr("修改了 {0} · {1}", [ROLE_LABEL.member, tr("创建和取消任务")]), `${tr("本人")} → ${tr("全部")}`),
    make(690, "permission", tr("陈思远"), tr("修改了 {0} · {1}", [ROLE_LABEL.member, tr("查看任务")]), `${tr("本人")} → ${tr("全部")}`),
    make(1180, "member", tr("林嘉禾"), tr("修改了 {0} 的账号状态", [tr("沈亦舒")]), `${tr("启用")} → ${tr("停用")}`),
    make(1540, "model", tr("陈思远"), tr("修改了{0}的默认模型", [tr("自动化")]), `${tr("跟随默认")} → GPT-5.1 Mini`),
    make(2100, "member", tr("陈思远"), tr("给 {0} 开通了账号", [tr("顾明朗")]), ""),
    make(2840, "permission", tr("林嘉禾"), tr("修改了 {0} · {1}", [ROLE_LABEL.admin, tr("审批任务")]), `${tr("本人")} → ${tr("全部")}`),
    make(3600, "setting", tr("陈思远"), tr("修改了设置"), `${tr("关闭")} → ${tr("开启")}`),
  ]
}

function formatCoreEntries(
  raw: CoreAudit[],
  view: PermissionsView | undefined,
  folk: PeopleView["people"],
  directoryState: AuditDirectoryState,
): AuditItem[] {
  const snapshot = new Map(permissionGroups.flatMap((g) => g.rows).map((row) => [row.id, row]))
  const corePerms = new Map((view?.permissions ?? []).map((p) => [p.id, p]))
  const labels = view?.labels

  const permLabelOf = (id: string) => {
    const coreLabel = labels?.permissions[id]
    const shortLabel = SHORT_PERMISSION_LABELS[id]
    if (id === "integrations:read") return tr("查看插件")
    if (shortLabel !== undefined && coreLabel !== undefined) return tr(shortLabel)
    return coreLabel ?? snapshot.get(id)?.label ?? ""
  }

  const permValueOf = (permId: string, value: string) => {
    const corePerm = corePerms.get(permId)
    const prefix = corePerm?.prefix ?? snapshot.get(permId)?.prefix ?? ""
    return labels?.choices[`${prefix}${value}`] ?? VALUE_LABEL[value as Value] ?? value
  }

  const personLabels = {
    member: tr("成员"),
    loading: tr("成员（加载中）"),
    unavailable: tr("未知成员"),
    removed: tr("已移除的成员"),
  }
  const person = (ref: string) => resolveAuditPerson(ref, folk, directoryState, personLabels)
  const roleName = (v: string) => ROLE_LABEL[v as Role] ?? v
  const STATUS: Record<string, string> = { active: tr("启用"), disabled: tr("停用"), invited: tr("已邀请") }
  const MODEL_USE: Record<string, string> = { "model.task": tr("任务"), "model.chat": tr("对话"), "model.automation": tr("自动化") }
  const change = (before: string, after: string, say: (v: string) => string) =>
    before || after ? `${before ? say(before) : "—"} → ${after ? say(after) : "—"}` : ""
  const listDiff = (before: string, after: string) => {
    const a = new Set(before.split(",").map((x) => x.trim()).filter(Boolean))
    const b = new Set(after.split(",").map((x) => x.trim()).filter(Boolean))
    return [...[...b].filter((x) => !a.has(x)).map((x) => `+ ${x}`), ...[...a].filter((x) => !b.has(x)).map((x) => `− ${x}`)].join("  ")
  }

  return raw.map((e, index) => {
    const pLabel = e.permission ? permLabelOf(e.permission) : ""
    const role = ROLE_LABEL[e.target as Role]
    const whom = person(e.target)
    const [what, to] =
      pLabel && role ? [tr("修改了 {0} · {1}", [role, pLabel]), change(e.before, e.after, (v) => permValueOf(e.permission, v))]
      : e.action === "user.role" ? [tr("修改了 {0} 的角色", [whom]), change(e.before, e.after, roleName)]
      : e.action === "user.status" ? [tr("修改了 {0} 的账号状态", [whom]), change(e.before, e.after, (v) => STATUS[v] ?? v)]
      : e.action === "user.invite" ? [tr("邀请了 {0}", [whom]), ""]
      : e.action === "user.provision" ? [tr("给 {0} 开通了账号", [whom]), ""]
      : e.action === "artifact.rename" ? [tr("重命名了资料"), change(e.before, e.after, (v) => v)]
      : e.action === "artifact.delete" ? [tr("删除了资料 {0}", [e.before]), ""]
      : MODEL_USE[e.action] ? [tr("修改了{0}的默认模型", [MODEL_USE[e.action]]), change(e.before, e.after, (v) => humanizeModelId(v, tr("跟随默认")))]
      : e.action.startsWith("pkg_allow") ? [tr("修改了可安装的软件包"), listDiff(e.before, e.after)]
      : [tr("修改了设置"), change(e.before, e.after, (v) => v)]
    return {
      id: `${e.ts}-${e.actor}-${e.action}-${index}`,
      category: classifyAuditAction(e),
      who: person(e.actor),
      what,
      to,
      at: whenExact(e.ts, e.ts),
      ts: e.ts,
    }
  })
}

export function AuditLogPage() {
  const { live } = useSession()
  const auditQuery = useQuery({
    queryKey: ["permissions", "audit", 100],
    queryFn: () => api<{ entries: CoreAudit[] }>("/api/permissions/audit?limit=100"),
    enabled: live,
  })
  const viewQuery = useQuery({
    queryKey: ["permissions", lang],
    queryFn: () => api<PermissionsView>(`/api/permissions?lang=${lang}`),
    enabled: live,
  })
  const peopleQuery = useQuery({
    queryKey: ["people"],
    queryFn: () => api<PeopleView>("/api/people"),
    enabled: live,
  })

  const directoryState: AuditDirectoryState =
    peopleQuery.isSuccess
      ? "ready"
      : peopleQuery.isError
        ? peopleQuery.error instanceof ApiError && peopleQuery.error.status === 403
          ? "forbidden"
          : "error"
        : "loading"

  const [demoTick, setDemoTick] = useState(0)
  const items = useMemo<AuditItem[]>(() => {
    if (!live) {
      void demoTick
      return getDemoAuditEntries(buildDemoAuditSeed)
    }
    return formatCoreEntries(auditQuery.data?.entries ?? [], viewQuery.data, peopleQuery.data?.people ?? [], directoryState)
  }, [live, demoTick, auditQuery.data?.entries, viewQuery.data, peopleQuery.data?.people, directoryState])

  const [selectedCategories, setSelectedCategories] = useState<string[]>([])
  const [selectedActors, setSelectedActors] = useState<string[]>([])

  const categoryOptions = useMemo(
    () =>
      CATEGORY_ORDER
        .map((c) => ({ value: c, label: CATEGORY_META[c].label, count: items.filter((item) => item.category === c).length }))
        .filter((o) => o.count > 0),
    [items]
  )

  const actorOptions = useMemo(() => {
    const counts = new Map<string, number>()
    for (const item of items) counts.set(item.who, (counts.get(item.who) ?? 0) + 1)
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([who, count]) => ({ value: who, label: who, count }))
  }, [items])

  const filtered = useMemo(
    () =>
      items.filter(
        (item) =>
          (selectedCategories.length === 0 || selectedCategories.includes(item.category)) &&
          (selectedActors.length === 0 || selectedActors.includes(item.who))
      ),
    [items, selectedCategories, selectedActors]
  )

  const sortOptions = [
    { value: "recent", label: tr("最新在前"), compare: (a: AuditItem, b: AuditItem) => b.ts.localeCompare(a.ts) },
    { value: "oldest", label: tr("最早在前"), compare: (a: AuditItem, b: AuditItem) => a.ts.localeCompare(b.ts) },
  ]

  const tools = useListTools(
    filtered,
    (item) => `${CATEGORY_META[item.category].label} ${item.who} ${item.what} ${item.to}`,
    sortOptions
  )

  const filterKey = `${selectedCategories.join(",")}|${selectedActors.join(",")}`
  const paged = usePaged(tools.rows, `${filterKey}|${tools.key}`, MAIN_LIST_PAGE_SIZE)

  const isInitialLoading = live && auditQuery.isPending && items.length === 0
  const isRefreshing = live && auditQuery.isFetching && !auditQuery.isPending

  const handleRefresh = () => {
    if (live) {
      void auditQuery.refetch()
      if (peopleQuery.isError) void peopleQuery.refetch()
    } else {
      setDemoTick((n) => n + 1)
    }
  }

  if (live && auditQuery.error) {
    return (
      <Alert variant="destructive">
        <CircleAlert />
        <AlertTitle>{tr("审计日志加载失败")}</AlertTitle>
        <AlertDescription>
          {auditQuery.error instanceof ApiError && typeof auditQuery.error.detail === "string"
            ? auditQuery.error.detail
            : tr("请求失败，请重试")}
        </AlertDescription>
        <Button variant="outline" size="sm" className="col-start-2 mt-2 w-fit" onClick={() => void auditQuery.refetch()}>
          <RotateCw data-icon="inline-start" />{tr("重试")}
        </Button>
      </Alert>
    )
  }

  const auditMenus = [
    ...(categoryOptions.length > 1
      ? [{
          label: tr("类型"),
          values: selectedCategories,
          options: categoryOptions,
          onValuesChange: setSelectedCategories,
          isDefault: selectedCategories.length === 0,
        }]
      : []),
    ...(actorOptions.length > 1
      ? [{
          label: tr("操作人"),
          values: selectedActors,
          options: actorOptions,
          onValuesChange: setSelectedActors,
          isDefault: selectedActors.length === 0,
        }]
      : []),
  ]
  const clearFilters = () => {
    setSelectedCategories([])
    setSelectedActors([])
  }

  return (
    <div className="flex flex-col gap-4">
      {live && directoryState === "error" && (
        <div role="status" className="flex items-center gap-2 rounded-lg bg-warning-soft px-3 py-1.5 text-sm text-warning">
          <CircleAlert className="size-4 shrink-0" />
          {tr("成员目录暂时加载失败，部分成员姓名暂无法显示。")}
          <Button variant="ghost" size="sm" className="ml-auto" disabled={peopleQuery.isFetching} onClick={() => void peopleQuery.refetch()}>
            <RotateCw data-icon="inline-start" />{tr("重试")}
          </Button>
        </div>
      )}
      {(isInitialLoading || items.length > 0) && (
        <>
          <ListToolbar loading={isInitialLoading}>
            <ListIcons>
              <ListSearch value={tools.q} onChange={tools.setQ} label={tr("搜索审计日志")} />
              <ListFilterSort
                sort={{ label: tr("排序|成员列表"), value: tools.sort, options: sortOptions, onValueChange: tools.setSort }}
                menus={auditMenus}
                onClear={clearFilters}
              />
            </ListIcons>
            <IconTip label={tr("刷新审计日志")}>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={tr("刷新审计日志")}
                onClick={handleRefresh}
                disabled={isRefreshing}
                className="text-muted-foreground hover:text-foreground"
              >
                <RotateCw className={cn("size-4", isRefreshing && "animate-spin")} />
              </Button>
            </IconTip>
          </ListToolbar>
          <ActiveFilters items={filterChips(auditMenus)} onClearAll={clearFilters} />
        </>
      )}

      {isInitialLoading ? (
        <ListSkeleton meta="w-32" />
      ) : items.length === 0 ? (
        <PageEmpty title={tr("暂无审计记录")} description={tr("成员、权限、模型、软件包和工作区设置的变更会显示在这里。")} />
      ) : tools.rows.length > 0 ? (
        <ListTable className={RUN_TABLE}>
          <TableHeader>
            <TableRow>
              <TableHead className={RUN_FIT}>{tr("类型")}</TableHead>
              <TableHead className="w-[18%] max-w-[180px] max-sm:hidden">{tr("操作人")}</TableHead>
              <TableHead className={cn(RUN_FIT, "max-sm:hidden")}>{tr("时间")}</TableHead>
              <TableHead className={RUN_REST}>{tr("内容")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paged.rows.map((item) => {
              const meta = CATEGORY_META[item.category]
              return (
                <TableRow key={item.id}>
                  <TableCell className={RUN_FIT}>
                    <StatusBadge tone={meta.tone} icon={meta.icon}>{meta.label}</StatusBadge>
                  </TableCell>
                  <TableCell className="max-w-[180px] max-sm:hidden">
                    <span className="block truncate font-medium text-foreground" title={item.who}>{item.who}</span>
                  </TableCell>
                  <TableCell className={cn(RUN_FIT, "text-muted-foreground! tabular-nums max-sm:hidden")} title={item.at}>
                    {item.ts ? <When value={item.ts} exact /> : <Written text={item.at} exact />}
                  </TableCell>
                  <TableCell className={RUN_REST}>
                    <div className="flex min-w-0 items-center gap-2 max-sm:flex-col max-sm:items-start max-sm:gap-1 max-sm:py-2">
                      <span className="min-w-0 truncate text-muted-foreground max-sm:line-clamp-2 max-sm:whitespace-normal" title={item.what}>{item.what}</span>
                      {item.to && (
                        <Badge variant="outline" className="max-w-[50%] min-w-0 shrink justify-start font-normal max-sm:max-w-full" title={item.to}>
                          <span className="truncate">{item.to}</span>
                        </Badge>
                      )}
                    </div>
                    <div className="flex min-w-0 items-center gap-1 pb-2 text-xs text-muted-foreground sm:hidden">
                      <span className="min-w-0 truncate">{item.who}</span>
                      {item.ts && <><span>·</span><When value={item.ts} exact className="shrink-0 tabular-nums" /></>}
                    </div>
                  </TableCell>
                </TableRow>
              )
            })}
            <FillerRows paged={paged} cols={4} />
          </TableBody>
        </ListTable>
      ) : (
        <NoMatch className="flex flex-col items-center gap-3">
          <span>{tools.q.trim() ? tr("未找到与「{0}」匹配的记录", [tools.q.trim()]) : tr("没有符合筛选条件的记录")}</span>
          <Button variant="secondary" size="sm" onClick={() => { clearFilters(); tools.setQ("") }}>{tr("清除筛选")}</Button>
        </NoMatch>
      )}
      {!isInitialLoading && <TablePager paged={paged} searching={tools.searching} />}
    </div>
  )
}
