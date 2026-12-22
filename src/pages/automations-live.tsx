// The automations page on core's data (console/routers/automations.py). The list is
// GET /api/automations; an automation's page reads GET /api/automations/{id} and its events
// (/events: the window's counts, then the recent runs and refusals). Create and edit share one
// form whose fields are the agent tool's own (title, instructions, triggers, model, MCP scope,
// webhook filter, max runs per hour). Run now, retry a run, rotate the webhook key and cancel are
// buttons on the page. Core has no pause: an automation runs until it is cancelled.
import { parseUrlList, serializeUrlList, useUrlState } from "@/lib/url-state"
import * as React from "react"
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query"
import { CalendarClock, ChevronRight, Copy, Eye, GitBranch, KeyRound, MessageCircle, Pencil, Play, Plus, RotateCw, Server, Table2, Trash2, Webhook, X, Zap } from "lucide-react"
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"
import { toast } from "@/lib/toast"

import { DetailGrid, DetailHead, DetailTabs, EditActions, Facts, FactTag, HeadMore, InfoPanel, openDetail, Panel, PanelRow, Prop, Section, useListed } from "@/components/detail"
import { useDraftGuard } from "@/components/draft-guard"
import { Markdown } from "@/components/markdown"
import { MenuSelect } from "@/components/menu-select"
import { RunRate, RunStrip, RunStripHelp } from "@/components/run-strip"
import { ActiveFilters, byName, FillerRows, filterChips, InlineEmpty, ItemFacts, ItemList, ItemRow, ListFilterSort, ListIcons, ListSearch, ListToolbar, LogoTile, MAIN_LIST_PAGE_SIZE, NoMatch, OpenableTableRow, SegmentEmpty, PageEmpty, RowMenu, RUN_FIT, RUN_REST, TablePager, useListTools, usePaged, RUN_TABLE, ListTable } from "@/components/page-table"
import { StatusBadge } from "@/components/status"
import { TopBar } from "@/components/top-bar"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { DAY_LABEL, type Freq, type Schedule } from "@/data"
import { lang, tr } from "@/i18n"
import { api, ApiError, errorText, type Me } from "@/lib/api"
import { automationsListQuery } from "@/lib/page-queries"
import { automationEventsPollInterval } from "@/lib/polling"
import { buildRule, githubTriggerEvents, localZone, nextRun, parseRule, readableGoal, zoneOf, type AutomationDetail, type BuiltinOption, type CoreAutomation, type CoreTrigger, type EventRow, type Events, type McpOption, type ModelAccess } from "@/lib/automations"
import { triggerText, triggersSummary, recurrenceText } from "@/lib/trigger-copy"
import { useSlackUserName } from "@/lib/people"
import { navigate } from "@/lib/router"
import { cn } from "@/lib/utils"
import { when, whenExact } from "@/lib/time"
import { When } from "@/components/when"
import { useSession, warm } from "@/session"
import { zoneLabel, zoneName } from "@/lib/timezones"
import { ListSkeleton, LoadError } from "@/components/page-table"
import { DetailSkeleton } from "@/components/detail"

const path = (id: string) => `/api/automations/${encodeURIComponent(id)}`
const automationQuery = (id: string) => ({ queryKey: ["automations", "one", id], queryFn: () => api<AutomationDetail>(path(id)) })
const eventsQuery = (id: string) => ({ queryKey: ["automations", "events", id], queryFn: () => api<Events>(`${path(id)}/events`) })
const KIND_ICON: Record<string, typeof Zap> = { schedule: CalendarClock, github: GitBranch, custom: Webhook, feishu_base: Table2 }
const KIND_LABEL: Record<string, string> = { schedule: tr("按时间"), github: "GitHub", custom: "Webhook", feishu_base: tr("多维表格") }
const kindOf = (a: { triggers: CoreTrigger[] }) => a.triggers[0]?.type ?? "custom"
const count = (d: Record<string, string | number>, k: string) => Number(d[k]) || 0
// core's daily counts as the strip reads them; a delivery it turned away counts as skipped.
const stripDays = (days?: Record<string, string | number>[]) => days?.map((d) => ({ key: String(d.day), ok: count(d, "succeeded"), failed: count(d, "failed"), skipped: count(d, "skipped") + count(d, "rejected") }))
const eventDriven = (a: { triggers: CoreTrigger[] }) => a.triggers.some((t) => t.type !== "schedule")
// core stores the cap as {"max_runs": n, "window_minutes": 60}; "{}" is uncapped.
const maxRuns = (raw?: string) => { try { return (JSON.parse(raw || "{}") as { max_runs?: number }).max_runs || undefined } catch { return undefined } }

export function LiveAutomationsPage({ sub }: { sub?: string }) {
  if (sub === "new") return <AutomationForm />
  if (sub?.endsWith("/edit")) return <EditAutomation id={sub.slice(0, -5)} />
  if (sub) return <LiveAutomation key={sub} id={sub} />
  return <LiveAutomationsHome />
}

function LiveAutomationsHome() {
  const [viewTab, setViewTab] = useUrlState<"list" | "runs">("tab", "list", ["list", "runs"])
  return (
    <div className="flex flex-col">
      <DetailTabs
        value={viewTab}
        onValueChange={setViewTab}
        label={tr("自动化")}
        variant="plain"
        tabs={[
          { id: "list", label: tr("列表") },
          { id: "runs", label: tr("运行记录") },
        ]}
      />
      {viewTab === "runs" ? <LiveAutomationRuns /> : <LiveAutomationList />}
    </div>
  )
}

type AggregatedRun = {
  key: string
  automationId: string
  automationTitle: string
  row: EventRow
  atMs: number
}

const OK_OUTCOMES = new Set(["delivered", "silent"])
const OUTCOME_ORDER = ["delivered", "silent", "failed", "running", "skipped", "stopped", "rejected"] as const

function AutomationRunsBoard({
  runs,
  automations,
  showAutomation = false,
  canWrite,
  isInitialLoading,
  isRefreshing,
  onRefresh,
  empty,
  persistUrl = false,
}: {
  runs: AggregatedRun[]
  automations?: CoreAutomation[]
  showAutomation?: boolean
  canWrite: boolean
  isInitialLoading: boolean
  isRefreshing: boolean
  onRefresh: () => void
  empty?: React.ReactNode
  persistUrl?: boolean
}) {
  const queries = useQueryClient()
  const [urlAutoParam, setUrlAutoParam] = useUrlState("automation", "")
  const [urlOutcomeParam, setUrlOutcomeParam] = useUrlState("outcome", "")
  const [urlWindow, setUrlWindow] = useUrlState("window", "all", ["all", "24h", "7d"] as const)
  const [localWindow, setLocalWindow] = React.useState<"all" | "24h" | "7d">("all")
  const runWindow = persistUrl ? urlWindow : localWindow
  const setRunWindow = persistUrl ? setUrlWindow : setLocalWindow
  const [localAutos, setLocalAutos] = React.useState<string[]>([])
  const [localOutcomes, setLocalOutcomes] = React.useState<string[]>([])

  const autoIds = React.useMemo(() => (automations ?? []).map((a) => a.id), [automations])
  const selectedAutos = persistUrl ? parseUrlList(urlAutoParam, autoIds) : localAutos
  const selectedOutcomes = persistUrl ? parseUrlList(urlOutcomeParam, [...OUTCOME_ORDER]) : localOutcomes
  const setSelectedAutos = (values: string[]) =>
    persistUrl ? setUrlAutoParam(serializeUrlList(values, autoIds)) : setLocalAutos(values)
  const setSelectedOutcomes = (values: string[]) =>
    persistUrl ? setUrlOutcomeParam(serializeUrlList(values, [...OUTCOME_ORDER])) : setLocalOutcomes(values)

  const retryRun = useMutation({
    mutationFn: ({ automationId, taskId }: { automationId: string; taskId: string }) =>
      api(`${path(automationId)}/runs/${encodeURIComponent(taskId)}/retry`, { method: "POST" }),
    onSuccess: () => toast.success(tr("已提交重试请求")),
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["automations"] }),
  })

  const [nowMs, setNowMs] = React.useState(() => Date.now())

  React.useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  const scopedRuns = React.useMemo(
    () => showAutomation && selectedAutos.length > 0 ? runs.filter((item) => selectedAutos.includes(item.automationId)) : runs,
    [runs, selectedAutos, showAutomation],
  )
  const cutoff = runWindow === "all" ? -Infinity : nowMs - (runWindow === "24h" ? 1 : 7) * 86_400_000

  const summary = React.useMemo(() => {
    const dayAgo = nowMs - 24 * 60 * 60 * 1000
    const weekAgo = nowMs - 7 * 24 * 60 * 60 * 1000
    let ok24h = 0
    let fail24h = 0
    let ok7d = 0
    let fail7d = 0
    for (const item of scopedRuns) {
      const countN = Math.max(1, item.row.n || 1)
      const isOk = OK_OUTCOMES.has(item.row.outcome)
      const isFail = item.row.outcome === "failed"
      if (!isOk && !isFail) continue
      if (item.atMs >= weekAgo) {
        if (isOk) ok7d += countN
        if (isFail) fail7d += countN
      }
      if (item.atMs >= dayAgo) {
        if (isOk) ok24h += countN
        if (isFail) fail24h += countN
      }
    }
    return { ok24h, fail24h, ok7d, fail7d }
  }, [scopedRuns, nowMs])

  const filtered = React.useMemo(
    () =>
      scopedRuns.filter((item) => {
        if (item.atMs < cutoff) return false
        if (selectedOutcomes.length > 0 && !selectedOutcomes.includes(item.row.outcome)) return false
        return true
      }),
    [scopedRuns, cutoff, selectedOutcomes],
  )

  const sortOptions = React.useMemo(
    () => [
      { value: "recent", label: tr("最近执行"), compare: (a: AggregatedRun, b: AggregatedRun) => b.atMs - a.atMs },
      { value: "duration", label: tr("用时最长"), compare: (a: AggregatedRun, b: AggregatedRun) => (b.row.seconds ?? -1) - (a.row.seconds ?? -1) },
    ],
    [],
  )

  const tools = useListTools(
    filtered,
    (item) => `${showAutomation ? `${item.automationTitle} ` : ""}${plain(item.row.what)} ${OUTCOME[item.row.outcome]?.label ?? item.row.outcome}`,
    sortOptions,
  )
  const paged = usePaged(tools.rows, `${runWindow}|${selectedAutos.join(",")}|${selectedOutcomes.join(",")}|${tools.key}`, MAIN_LIST_PAGE_SIZE)

  const handleRefresh = () => {
    setNowMs(Date.now())
    onRefresh()
  }

  const toggleOutcomePreset = (preset: string[], period: "24h" | "7d") => {
    const same = runWindow === period && preset.length === selectedOutcomes.length && preset.every((v) => selectedOutcomes.includes(v))
    setSelectedOutcomes(same ? [] : preset)
    setRunWindow(same ? "all" : period)
  }

  const autoOptions = showAutomation
    ? (automations ?? []).map((a) => ({
        value: a.id,
        label: a.title,
        count: runs.filter((r) => r.automationId === a.id).length,
      }))
    : []
  const outcomeOptions = OUTCOME_ORDER
    .map((o) => ({
      value: o,
      label: OUTCOME[o]?.label ?? o,
      count: scopedRuns.filter((r) => r.atMs >= cutoff && r.row.outcome === o).length,
    }))
    .filter((o) => o.count > 0 || selectedOutcomes.includes(o.value))

  const okPresetActive = selectedOutcomes.length === 2 && selectedOutcomes.includes("delivered") && selectedOutcomes.includes("silent")
  const failPresetActive = selectedOutcomes.length === 1 && selectedOutcomes[0] === "failed"
  const colCount = showAutomation ? 5 : 4

  return (
    <div className="flex flex-col gap-4">
      {!isInitialLoading && runs.length > 0 && (
        <div className="grid grid-cols-2 divide-y divide-border/70 overflow-hidden rounded-xl border border-border/70 bg-muted/25 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          {[
            { label: tr("成功 · 24 小时"), value: summary.ok24h, period: "24h" as const, kind: "ok" as const },
            { label: tr("失败 · 24 小时"), value: summary.fail24h, period: "24h" as const, kind: "fail" as const },
            { label: tr("成功 · 7 天"), value: summary.ok7d, period: "7d" as const, kind: "ok" as const },
            { label: tr("失败 · 7 天"), value: summary.fail7d, period: "7d" as const, kind: "fail" as const },
          ].map((stat) => {
            const active = stat.period === runWindow && (stat.kind === "fail" ? failPresetActive : okPresetActive)
            return (
              <button
                key={stat.label}
                type="button"
                aria-pressed={active}
                onClick={() => toggleOutcomePreset(stat.kind === "fail" ? ["failed"] : ["delivered", "silent"], stat.period)}
                className={cn(
                  "flex flex-col items-start px-4 py-3 text-left transition-colors hover:bg-muted/50",
                  active && "bg-muted/70",
                )}
              >
                <span className="text-xs text-muted-foreground">{stat.label}</span>
                <span
                  className={cn(
                    "mt-1 text-xl font-medium tracking-tight tabular-nums",
                    stat.kind === "fail" && stat.value > 0
                      ? "text-destructive"
                      : stat.value === 0
                        ? "text-muted-foreground"
                        : "text-foreground",
                  )}
                >
                  {stat.value.toLocaleString()}
                </span>
              </button>
            )
          })}
        </div>
      )}

      {(isInitialLoading || runs.length > 0) && (() => {
        const runMenus = [
          ...(showAutomation && autoOptions.length > 1
            ? [{
                label: tr("自动化"),
                values: selectedAutos,
                options: autoOptions,
                onValuesChange: setSelectedAutos,
                isDefault: selectedAutos.length === 0,
              }]
            : []),
          ...(outcomeOptions.length > 0
            ? [{
                label: tr("结果"),
                values: selectedOutcomes,
                options: outcomeOptions,
                onValuesChange: setSelectedOutcomes,
                isDefault: selectedOutcomes.length === 0,
              }]
            : []),
        ]
        const chips = filterChips(runMenus)
        if (runWindow !== "all") {
          chips.push({
            key: "window",
            label: runWindow === "24h" ? tr("过去 24 小时") : tr("过去 7 天"),
            onClear: () => setRunWindow("all"),
          })
        }
        const clearRunFilters = () => {
          setRunWindow("all")
          setSelectedAutos([])
          setSelectedOutcomes([])
        }
        return (
          <>
            <ListToolbar loading={isInitialLoading}>
              <ListIcons>
                <ListSearch value={tools.q} onChange={tools.setQ} label={tr("搜索运行记录")} />
                <ListFilterSort
                  sort={{ label: tr("排序|成员列表"), value: tools.sort, options: sortOptions, onValueChange: tools.setSort }}
                  menus={runMenus}
                  onClear={clearRunFilters}
                />
              </ListIcons>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={tr("刷新运行记录")}
                onClick={handleRefresh}
                disabled={isRefreshing}
                className="text-muted-foreground hover:text-foreground"
              >
                <RotateCw className={cn("size-4", isRefreshing && "animate-spin")} />
              </Button>
            </ListToolbar>
            <ActiveFilters items={chips} onClearAll={clearRunFilters} />
          </>
        )
      })()}

      {isInitialLoading ? (
        <ListSkeleton meta="w-32" />
      ) : runs.length === 0 ? (
        empty ?? <PageEmpty title={tr("还没有运行记录")} description={tr("自动化按计划或事件触发后，每次执行结果都会显示在这里。")} />
      ) : tools.rows.length > 0 ? (
        <ListTable className={RUN_TABLE}>
          <TableHeader>
            <TableRow>
              <TableHead className={RUN_FIT}>{tr("结果")}</TableHead>
              {showAutomation && <TableHead className="w-[24%] max-w-[220px] max-sm:hidden">{tr("自动化")}</TableHead>}
              <TableHead className={cn(RUN_FIT, "max-sm:hidden")}>{tr("时间")}</TableHead>
              <TableHead className={RUN_REST}>{tr("摘要")}</TableHead>
              <TableHead className="w-12"><span className="sr-only">{tr("操作")}</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paged.rows.map((item) => {
              const r = item.row
              const o = OUTCOME[r.outcome] ?? { tone: "idle" as const, label: r.outcome }
              const what = plain(r.what)
              const openTarget = r.task_id
                ? () => navigate(`activity/${r.task_id}`)
                : showAutomation
                  ? () => openDetail("automations", item.automationId)
                  : undefined
              const automationLink = showAutomation && (
                <a
                  href={`/automations/${item.automationId}`}
                  onClick={(e) => {
                    e.stopPropagation()
                  }}
                  className="block truncate font-medium text-foreground underline-offset-2 hover:underline"
                  title={item.automationTitle}
                >
                  {item.automationTitle}
                </a>
              )
              const cells = (
                <>
                  <TableCell className={RUN_FIT}>
                    <StatusBadge tone={o.tone}>{o.label}{r.n > 1 ? ` ×${r.n}` : ""}</StatusBadge>
                  </TableCell>
                  {showAutomation && (
                    <TableCell className="max-w-[220px] max-sm:hidden">
                      {automationLink}
                    </TableCell>
                  )}
                  <TableCell
                    className={cn(RUN_FIT, "text-muted-foreground! tabular-nums max-sm:hidden")}
                    title={[whenExact(r.at), r.seconds !== null && tr("用时 {0}", [`${r.seconds}s`])].filter(Boolean).join(" · ")}
                  >
                    {whenExact(r.at)}
                  </TableCell>
                  <TableCell className={cn(RUN_REST, "text-muted-foreground!")} title={what}>
                    {showAutomation && <div className="sm:hidden">{automationLink}</div>}
                    <span className="block truncate max-sm:line-clamp-2 max-sm:whitespace-normal max-sm:break-words max-sm:text-xs">{what || "—"}</span>
                    <When value={r.at} exact className="block truncate text-xs tabular-nums sm:hidden" />
                  </TableCell>
                  <TableCell className="py-0!">
                    <RowMenu
                      items={[
                        ...(r.retryable && canWrite
                          ? [{
                              label: tr("重试"),
                              icon: RotateCw,
                              disabled: retryRun.isPending,
                              onSelect: () => retryRun.mutate({ automationId: item.automationId, taskId: r.task_id }),
                            }]
                          : []),
                        ...(r.task_id
                          ? [{ label: tr("查看任务"), icon: MessageCircle, href: `/activity/${r.task_id}` }]
                          : []),
                        ...(showAutomation
                          ? [{ label: tr("查看自动化"), icon: Eye, onSelect: () => openDetail("automations", item.automationId) }]
                          : []),
                      ]}
                    />
                  </TableCell>
                </>
              )
              return openTarget ? (
                <OpenableTableRow key={item.key} onOpen={openTarget}>{cells}</OpenableTableRow>
              ) : (
                <TableRow key={item.key}>{cells}</TableRow>
              )
            })}
            <FillerRows paged={paged} cols={colCount} />
          </TableBody>
        </ListTable>
      ) : tools.searching ? (
        <NoMatch>{tr("没有与「{0}」匹配的运行记录", [tools.q.trim()])}</NoMatch>
      ) : (
        <SegmentEmpty />
      )}
      <TablePager paged={paged} searching={tools.searching} />
    </div>
  )
}

function LiveAutomationRuns() {
  const { can } = useSession()
  const write = can("tasks:write")
  const list = useQuery({
    ...automationsListQuery,
    refetchInterval: (q) => q.state.error && !q.state.data ? false : 60_000,
  })
  const items = React.useMemo(() => list.data?.automations ?? [], [list.data?.automations])

  const eventQueries = useQueries({
    queries: items.map((a) => ({
      ...eventsQuery(a.id),
      staleTime: 15_000,
      refetchInterval: (q: { state: { error: unknown; data?: Events } }) =>
        q.state.error && !q.state.data ? false : automationEventsPollInterval(q.state.data?.rows),
    })),
  })

  const allRuns = React.useMemo<AggregatedRun[]>(() => {
    const out: AggregatedRun[] = []
    items.forEach((a, idx) => {
      const rows = eventQueries[idx]?.data?.rows ?? []
      rows.forEach((row, rIdx) => {
        const parsed = Date.parse(row.at)
        out.push({
          key: `${a.id}-${row.task_id || rIdx}-${row.at}`,
          automationId: a.id,
          automationTitle: a.title,
          row,
          atMs: Number.isNaN(parsed) ? 0 : parsed,
        })
      })
    })
    out.sort((a, b) => b.atMs - a.atMs)
    return out
  }, [items, eventQueries])

  if (list.error && !list.data) {
    return <LoadError title={tr("自动化加载失败")} error={list.error} retry={() => void list.refetch()} />
  }

  const isInitialLoading = !list.data || (items.length > 0 && eventQueries.every((q) => q.isPending && !q.data))
  const isRefreshing = list.isFetching || eventQueries.some((q) => q.isFetching)
  const failedQueries = eventQueries.filter((q) => q.isError)
  const missing = eventQueries.filter((q) => q.isError && !q.data)

  if (items.length > 0 && missing.length === items.length) {
    return (
      <LoadError
        title={tr("运行记录加载失败")}
        error={missing[0].error}
        retry={() => failedQueries.forEach((q) => void q.refetch())}
      />
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {failedQueries.length > 0 && (
        <div role="status" className="flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-sm text-muted-foreground">
          {failedQueries.length === 1
            ? tr("未能加载此自动化的运行记录，统计可能不完整。")
            : tr("未能加载 {0} 个自动化的运行记录，统计可能不完整。", [failedQueries.length])}
          <Button size="sm" variant="outline" onClick={() => failedQueries.forEach((q) => void q.refetch())}>
            {tr("重试")}
          </Button>
        </div>
      )}
      <AutomationRunsBoard
        runs={allRuns}
        automations={items}
        showAutomation
        persistUrl
        canWrite={write}
        isInitialLoading={isInitialLoading}
        isRefreshing={isRefreshing}
        onRefresh={() => {
          void list.refetch()
          eventQueries.forEach((q) => void q.refetch())
        }}
        empty={
          items.length === 0 ? (
            <PageEmpty title={tr("还没有自动化")} description={tr("创建自动化后，所有执行记录都会汇总显示在这里。")}>
              {write && <Button variant="secondary" onClick={() => navigate("automations/new")}><Plus data-icon="inline-start" />{tr("新建自动化")}</Button>}
            </PageEmpty>
          ) : undefined
        }
      />
    </div>
  )
}

// The tools an automation may narrow, in the person's words; a name this page does not know shows as itself.
function builtinLabel(name: string) {
  return name === "search_web" ? tr("搜索网页") : name === "fetch_web" ? tr("读取网页") : name
}

function LiveAutomationList() {
  const { me, can } = useSession()
  const viewerZone = zoneFor(me)
  const list = useQuery({
    ...automationsListQuery,
    refetchInterval: (q) => q.state.error && !q.state.data ? false : 60_000,
  })
  const items = list.data?.automations ?? []
  const [kindParam, setKindParam] = useUrlState("kind", "")
  const kinds = parseUrlList(kindParam, ["schedule", "event"])
  const kindKey = kinds.join(",")
  const setKinds = (values: string[]) => setKindParam(serializeUrlList(values, ["schedule", "event"]))
  // An automation with both a schedule and an event trigger belongs under both choices.
  const hasSchedule = (a: CoreAutomation) => a.triggers.some((t) => t.type === "schedule")
  const filterOptions = [
    { value: "schedule", label: tr("按时间|触发方式"), ...(!list.data ? {} : { count: items.filter(hasSchedule).length }) },
    { value: "event", label: tr("按事件|触发方式"), ...(!list.data ? {} : { count: items.filter(eventDriven).length }) },
  ]
  const rows = items.filter((a) => kinds.length === 0 || (kinds.includes("schedule") && hasSchedule(a)) || (kinds.includes("event") && eventDriven(a)))
  const tools = useListTools(rows, (a) => `${a.title} ${a.goal}`, byName((a: CoreAutomation) => a.title))
  const paged = usePaged(tools.rows, `${kindKey}|${tools.key}`, MAIN_LIST_PAGE_SIZE)
  useListed("automations", tools.rows.map((a) => `/automations/${a.id}`))
  const write = can("tasks:write")
  const [running, setRunning] = React.useState<CoreAutomation | null>(null)
  const [cancelling, setCancelling] = React.useState<CoreAutomation | null>(null)
  if (list.error && !list.data) return (
    <LoadError title={tr("自动化加载失败")} error={list.error} retry={() => void list.refetch()} />
  )
  return (
    <div className="flex flex-col gap-4">
      {(!list.data || items.length > 0) && (() => {
        const autoMenus = [{
          label: tr("触发方式"),
          values: kinds,
          options: filterOptions,
          onValuesChange: setKinds,
          isDefault: kinds.length === 0,
        }]
        return (
          <>
            <ListToolbar loading={!list.data}>
              <ListIcons>
                <ListSearch value={tools.q} onChange={tools.setQ} label={tr("搜索自动化")} />
                <ListFilterSort
                  sort={{ label: tr("排序|成员列表"), value: tools.sort, options: byName((a: CoreAutomation) => a.title), onValueChange: tools.setSort }}
                  menus={autoMenus}
                  onClear={() => setKinds([])}
                />
                <RunStripHelp />
              </ListIcons>
              {write && <Button aria-label={tr("新建自动化")} onClick={() => navigate("automations/new")}><Plus data-icon="inline-start" className="max-sm:m-0" /><span className="max-sm:hidden">{tr("新建|自动化")}</span></Button>}
            </ListToolbar>
            <ActiveFilters items={filterChips(autoMenus)} onClearAll={() => setKinds([])} />
          </>
        )
      })()}
      {!list.data ? <ListSkeleton meta="w-32" /> : items.length === 0 ? (
        <PageEmpty title={tr("还没有自动化")} description={tr("让 Stevin 按计划时间或外部事件自动执行任务。你可以在此创建，或在对话中直接让 Stevin 配置。")}>
          {write && <Button variant="secondary" onClick={() => navigate("automations/new")}><Plus data-icon="inline-start" />{tr("新建自动化")}</Button>}
        </PageEmpty>
      ) : !rows.length && !tools.searching ? (
        <PageEmpty title={tr("此分类下没有自动化")} description={tr("切换分类查看其他自动化。")} />
      ) : tools.rows.length ? (
        <ItemList filler={paged.filler}>
          {paged.rows.map((a) => {
            const Icon = KIND_ICON[kindOf(a)] ?? Zap
            // When it last ran is in the automation itself. The list only says so when it has stopped
            // firing or missed a run.
            const warning = a.stalled ? tr("暂无后续运行计划") : a.missed_at ? tr("错过 {0}", [when(a.missed_at)]) : undefined
            const first = a.triggers[0]
            const scheduleZone = first?.type === "schedule" ? zoneOf(String((first as { rrule?: string }).rrule ?? "")) : null
            const otherZone = scheduleZone && scheduleZone !== viewerZone ? scheduleZone : null
            const summary = a.triggers.length ? triggersSummary(a.triggers) : undefined
            const meta = summary && otherZone ? <span title={zoneLabel(otherZone)}>{summary} · {zoneName(otherZone)}</span> : summary
            const runDays = stripDays(a.spark) ?? []
            const hasRuns = runDays.some((d) => d.ok + d.failed + d.skipped > 0)
            const mobileMeta = warning || meta || hasRuns
              ? <>{warning ?? meta}{hasRuns && <><span className="text-muted-foreground"> · </span><RunRate days={runDays} /></>}</>
              : undefined
            return (
              <ItemRow key={a.id} onOpen={() => openDetail("automations", a.id)} onIntent={() => { warm(automationQuery(a.id)); warm(eventsQuery(a.id)) }}
                media={<LogoTile><Icon /></LogoTile>} title={a.title} mobileMeta={mobileMeta}
                meta={meta}
                // No column heads: the strip says what it is on hover.
                status={<ItemFacts>
                  <span className="w-44 max-sm:hidden" title={tr("近 30 天")}><RunStrip days={runDays} /></span>
                  {warning && <span className="max-sm:hidden" title={a.missed_at && !a.stalled ? whenExact(a.missed_at) : undefined}><StatusBadge tone="warn">{warning}</StatusBadge></span>}
                </ItemFacts>}
                menu={<RowMenu items={[
                  { label: tr("查看详情"), icon: Eye, onSelect: () => openDetail("automations", a.id) },
                  ...(write ? [
                    { label: tr("立即运行"), icon: Play, onSelect: () => setRunning(a) },
                    { label: tr("编辑"), icon: Pencil, onSelect: () => navigate(`automations/${a.id}/edit`) },
                    "separator" as const,
                    { label: tr("删除"), icon: Trash2, destructive: true, onSelect: () => setCancelling(a) },
                  ] : []),
                ]} />} />
            )
          })}
        </ItemList>
      ) : (tools.searching ? <NoMatch>{tr("没有与「{0}」匹配的自动化", [tools.q.trim()])}</NoMatch> : <SegmentEmpty />)}
      <TablePager paged={paged} />
      <RunDialog a={running} onOpenChange={(o) => !o && setRunning(null)} />
      <CancelDialog a={cancelling} onOpenChange={(o) => !o && setCancelling(null)} />
    </div>
  )
}

// Run now: for an event-driven automation there is no delivery behind the run, so the person
// may say in words what it would have carried (`context`).
function RunDialog({ a, onOpenChange }: { a: { id: string; title: string; triggers: CoreTrigger[] } | null; onOpenChange: (o: boolean) => void }) {
  const queries = useQueryClient()
  const [context, setContext] = React.useState("")
  const run = useMutation({
    mutationFn: () => api(`${path(a!.id)}/run`, { method: "POST", body: context.trim() ? { context: context.trim() } : {} }),
    onSuccess: () => { toast.success(tr("已提交运行请求"), { description: a!.title }); setContext(""); onOpenChange(false) },
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["automations"] }),
  })
  return (
    <Dialog open={!!a} onOpenChange={onOpenChange}>
      <DialogContent className="gap-5 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{tr("立即运行")}</DialogTitle>
          <DialogDescription>{tr("运行一次「{0}」，结果照常发送。", [a?.title])}</DialogDescription>
        </DialogHeader>
        {a && eventDriven(a) && (
          <Field>
            <FieldLabel htmlFor="run-context">{tr("这次运行的内容")}</FieldLabel>
            <Textarea id="run-context" value={context} onChange={(e) => setContext(e.target.value)} maxLength={4000} placeholder={tr("例如：acme/web 的 issue #42 刚被打上 bug 标签")} className="min-h-24" />
            <FieldDescription className="text-xs">{tr("手动运行不会附带真实触发事件。你可以补充模拟的事件上下文（例如涉及的 Issue 或变更内容），也可留空直接运行。")}</FieldDescription>
          </Field>
        )}
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>{tr("取消")}</Button>
          <Button disabled={run.isPending} onClick={() => run.mutate()}>{tr("运行")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function CancelDialog({ a, onOpenChange, onDone }: { a: { id: string; title: string } | null; onOpenChange: (o: boolean) => void; onDone?: () => void }) {
  const queries = useQueryClient()
  const cancel = useMutation({
    mutationFn: () => api(`${path(a!.id)}/cancel`, { method: "POST" }),
    onSuccess: () => { toast.success(tr("已删除 {0}", [a!.title])); onOpenChange(false); onDone?.() },
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["automations"] }),
  })
  return (
    <AlertDialog open={!!a} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{tr("删除 {0}？", [a?.title])}</AlertDialogTitle>
          <AlertDialogDescription>{tr("它不会再运行；Webhook 地址会立即失效。已经运行过的任务记录保留在活动里。")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{tr("取消")}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={cancel.isPending} onClick={(e) => { e.preventDefault(); cancel.mutate() }}>{tr("删除")}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

const OUTCOME: Record<string, { tone: "ok" | "info" | "warn" | "bad" | "idle" | "running"; label: string }> = {
  delivered: { tone: "ok", label: tr("已生成结果") },
  silent: { tone: "idle", label: tr("无需汇报") },
  failed: { tone: "bad", label: tr("失败") },
  skipped: { tone: "idle", label: tr("已跳过") },
  stopped: { tone: "warn", label: tr("已停止") },
  running: { tone: "running", label: tr("进行中") },
  rejected: { tone: "warn", label: tr("已拒收") },
}

const runsConfig = {
  ok: { label: tr("完成|结果"), color: "var(--chart-2)" },
  failed: { label: tr("失败"), color: "var(--destructive)" },
  skipped: { label: tr("跳过|结果"), color: "var(--chart-3)" },
} satisfies ChartConfig
// A run's summary on one line: Markdown's marks off, a link down to its words.
const plain = (md: string) => md.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/(\*\*|__|`)/g, "").replace(/^\s*(#{1,6}|[-*>])\s+/gm, "").replace(/\s+/g, " ").trim()

function LiveAutomation({ id }: { id: string }) {
  const queries = useQueryClient()
  const detail = useQuery(automationQuery(id))
  const slackUserName = useSlackUserName()
  const events = useQuery({
    ...eventsQuery(id),
    refetchInterval: (q) => q.state.error && !q.state.data ? false : automationEventsPollInterval(q.state.data?.rows),
  })
  const [running, setRunning] = React.useState(false)
  const [cancelling, setCancelling] = React.useState(false)
  const [rotating, setRotating] = React.useState(false)
  const [showKey, setShowKey] = React.useState(false)
  const [showGoal, setShowGoal] = React.useState(false)
  const [tab, setTab] = React.useState<"overview" | "runs">("overview")
  const act = useMutation({
    mutationFn: ({ verb }: { verb: string; done?: string }) => api<{ secret?: string }>(`${path(id)}/${verb}`, { method: "POST" }),
    onSuccess: (r, { done }) => { if (done) toast.success(done); if (r?.secret) setShowKey(true) },
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["automations"] }),
  })
  const a = detail.data
  const detailRuns = React.useMemo<AggregatedRun[]>(() => {
    if (!a) return []
    return (events.data?.rows ?? [])
      .map((row, rIdx) => {
        const parsed = Date.parse(row.at)
        return {
          key: `${a.id}-${row.task_id || rIdx}-${row.at}`,
          automationId: a.id,
          automationTitle: a.title,
          row,
          atMs: Number.isNaN(parsed) ? 0 : parsed,
        }
      })
      .sort((x, y) => y.atMs - x.atMs)
  }, [a, events.data?.rows])
  if (detail.error && !a) return (
    <LoadError title={detail.error instanceof ApiError && detail.error.status === 404 ? tr("未找到该自动化") : tr("自动化加载失败")} error={detail.error} />
  )
  if (!a) return <DetailSkeleton />
  const Icon = KIND_ICON[kindOf(a)] ?? Zap
  const copy = async (text: string) => { try { await navigator.clipboard.writeText(text); toast.success(tr("已复制")) } catch { toast.error(tr("复制失败，请重试")) } }
  const limit = maxRuns(a.rate_limit)
  const stats = events.data?.stats
  const days = (events.data?.daily ?? []).map((d) => ({ date: String(d.day).slice(5).replace("-", "/"), ok: count(d, "succeeded"), failed: count(d, "failed"), skipped: count(d, "skipped") + count(d, "rejected") }))
  const longGoal = a.goal.length > 200 || a.goal.split("\n").length > 4
  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media={<Icon className="size-5" />}
        title={a.title}
        meta={<><span>{KIND_LABEL[kindOf(a)] ?? tr("自动化")}</span><span title={a.last_run_at ? whenExact(a.last_run_at) : undefined}>{a.last_run_at ? tr("上次运行 {0}", [when(a.last_run_at)]) : tr("尚未运行")}</span></>}
        status={a.stalled ? { tone: "warn", label: tr("暂无后续运行计划") } : { tone: "ok", label: tr("运行中") }}
        actions={a.can_write ? (
          <HeadMore>
            <DropdownMenuItem onSelect={() => setRunning(true)}><Play />{tr("立即运行")}</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => navigate(`automations/${a.id}/edit`)}><Pencil />{tr("编辑")}</DropdownMenuItem>
            {a.address && a.triggers.some((t) => t.type === "custom") && <DropdownMenuItem onSelect={() => setRotating(true)}><KeyRound />{tr("更换密钥")}</DropdownMenuItem>}
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => setCancelling(true)}><Trash2 />{tr("删除")}</DropdownMenuItem>
          </HeadMore>
        ) : undefined}
      />
      {/* 概况 is what it does, when, and how it has gone; 运行记录 is every run. */}
      <DetailTabs className="-mt-3 -mb-2" value={tab} onValueChange={setTab} label={tr("自动化")}
        tabs={[{ id: "overview", label: tr("概况") }, { id: "runs", label: tr("运行记录") }]} />
      {tab === "runs" ? (
        events.error && !events.data ? (
          <p className="text-sm text-destructive">{errorText(events.error)}</p>
        ) : (
          <AutomationRunsBoard
            runs={detailRuns}
            canWrite={a.can_write}
            isInitialLoading={!events.data}
            isRefreshing={events.isFetching}
            onRefresh={() => void events.refetch()}
            empty={
              <InlineEmpty>
                {a.can_write
                  ? tr("到了触发时间会自动运行；想先看看效果，点「立即运行」。")
                  : tr("尚未运行。")}
              </InlineEmpty>
            }
          />
        )
      ) : <DetailGrid className="gap-x-12 gap-y-8" aside={
        <Facts>
          <Prop label={tr("上次触发")}><When value={a.last_run_at} none={tr("尚未运行")} /></Prop>
          {a.triggers.some((t) => t.type === "schedule") && <Prop label={tr("时区")}><span>{a.triggers.map((t) => t.type === "schedule" ? zoneOf(String((t as { rrule: string }).rrule)) : null).filter((z): z is string => !!z).map(zoneLabel).join("、")}</span></Prop>}
          <Prop label={tr("模型")}><span>{a.model_display_name}{a.model_uses_default && <span className="text-muted-foreground"> · {tr("跟随默认")}</span>}{!a.model_available && <span className="text-destructive"> · {tr("不可用")}</span>}</span></Prop>
          <Prop label={tr("允许使用的 MCP")}>
            {a.mcp_scope === null ? <span className="text-muted-foreground">{tr("所有已接入的")}</span>
              : a.mcp_scope.length === 0 ? <span className="text-muted-foreground">{tr("不使用 MCP")}</span>
              : <div className="flex flex-wrap gap-1.5">{a.mcp_scope_resources.map((r) => <FactTag key={r.resource_id}>{r.logo ? <img src={r.logo} alt="" className="size-3.5" /> : <Server />}{r.title}</FactTag>)}</div>}
          </Prop>
          {a.builtin_scope != null && <Prop label={tr("允许使用的 Stevin Tools")}>
            {a.builtin_scope.length === 0 ? <span className="text-muted-foreground">{tr("不使用 Stevin Tools")}</span>
              : <div className="flex flex-wrap gap-1.5">{a.builtin_scope.map((name) => <FactTag key={name}>{builtinLabel(name)}</FactTag>)}</div>}
          </Prop>}
          {limit ? <Prop label={tr("频率上限")}><span>{tr("每小时最多 {0} 次", [limit])}</span></Prop> : null}
          <Prop label={tr("创建于")}><When value={a.created} /></Prop>
        </Facts>
      }>
        {a.missed_at && <InfoPanel tone="warn" title={tr("错过了一次运行")} body={tr("{0} 本该运行，但当时服务没有在线。错过的不会补跑；需要的话可以立即运行一次。", [whenExact(a.missed_at)])} />}
        {a.stalled && <InfoPanel tone="warn" title={tr("暂无后续运行计划")} body={tr("如需继续运行，请检查定时设置。")} />}
        <div className="flex flex-col items-start gap-2">
          <div className="relative w-full max-w-3xl">
            <Markdown text={readableGoal(a.goal, slackUserName)} breaks className={longGoal && !showGoal ? "max-h-36 overflow-hidden" : undefined} />
            {longGoal && !showGoal && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-background to-transparent" />}
          </div>
          {longGoal && <Button variant="secondary" size="sm" aria-expanded={showGoal} onClick={() => setShowGoal((v) => !v)}>{showGoal ? tr("收起") : tr("展开全部")}</Button>}
        </div>
        <Section title={tr("触发条件")} hint={a.triggers.length > 1 ? tr("满足任意一个就运行") : undefined}>
          <Panel role="list">
            {a.triggers.map((t, i) => { const I = KIND_ICON[t.type] ?? Zap; return <PanelRow key={i} role="listitem">
              <I className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{triggerText(t)}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{KIND_LABEL[t.type] ?? t.type}</span>
            </PanelRow> })}
          </Panel>
        </Section>
        {(a.address || a.address_error) && (
          <Section title={tr("Webhook 地址")} hint={tr("把事件 POST 到这个地址，请求头带上密钥。")}>
            <div className="flex flex-col gap-3">
              {a.address_error ? <p className="text-sm text-destructive">{a.address_error}</p> : <>
                <div className="flex items-center gap-2"><Input readOnly value={a.address} className="font-mono text-xs" aria-label={tr("Webhook 地址")} onFocus={(e) => e.currentTarget.select()} /><Button variant="outline" onClick={() => void copy(a.address!)}><Copy data-icon="inline-start" />{tr("复制")}</Button></div>
                {a.secret !== undefined && <div className="flex items-center gap-2">
                  <Input readOnly type={showKey ? "text" : "password"} value={a.secret} className="font-mono text-xs" aria-label={tr("密钥")} />
                  <Button variant="ghost" onClick={() => setShowKey((v) => !v)}>{showKey ? tr("隐藏") : tr("显示")}</Button>
                  <Button variant="outline" onClick={() => void copy(a.secret!)}><Copy data-icon="inline-start" />{tr("复制")}</Button>
                </div>}
                {a.webhook_filter && <p className="text-xs text-muted-foreground">{tr("只处理匹配这个正则的请求：")}<code className="font-mono">{a.webhook_filter}</code></p>}
              </>}
            </div>
          </Section>
        )}
        <Section title={tr("运行情况")} hint={!events.data ? tr("加载中") : [tr("近 {0} 天", [events.data.window_days]), stats?.fires ? stats.success_rate !== null ? tr("{0} 次 · 成功率 {1}%", [stats.fires.toLocaleString(), stats.success_rate]) : tr("{0} 次", [stats.fires.toLocaleString()]) : tr("尚未运行")].join(" · ")}
          action={detailRuns.length > 0 ? <Button variant="ghost" size="sm" className="-mr-2 text-muted-foreground" onClick={() => setTab("runs")}>{tr("运行记录")}<ChevronRight data-icon="inline-end" /></Button> : undefined}>
          <Panel className="py-4">
            {events.error && !events.data ? <p className="text-sm text-destructive">{errorText(events.error)}</p> : !events.data ? <Skeleton className="h-36 w-full" /> : (
              <ChartContainer config={runsConfig} className="aspect-auto h-36 w-full">
                <BarChart data={days} margin={{ left: -8, right: 4 }}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="date" tickLine={false} axisLine={false} minTickGap={24} />
                  <YAxis domain={[0, (dataMax: number) => Math.max(2, dataMax)]} allowDecimals={false} tickLine={false} axisLine={false} width={40} />
                  <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
                  <Bar dataKey="ok" stackId="r" fill="var(--color-ok)" maxBarSize={18} />
                  <Bar dataKey="failed" stackId="r" fill="var(--color-failed)" maxBarSize={18} />
                  <Bar dataKey="skipped" stackId="r" fill="var(--color-skipped)" radius={[2, 2, 0, 0]} maxBarSize={18} />
                  <ChartLegend itemSorter={null} content={<ChartLegendContent />} />
                </BarChart>
              </ChartContainer>
            )}
          </Panel>
        </Section>
      </DetailGrid>}
      <RunDialog a={running ? a : null} onOpenChange={(o) => !o && setRunning(false)} />
      <CancelDialog a={cancelling ? a : null} onOpenChange={(o) => !o && setCancelling(false)} onDone={() => navigate("automations")} />
      <AlertDialog open={rotating} onOpenChange={setRotating}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr("更换密钥？")}</AlertDialogTitle>
            <AlertDialogDescription>{tr("旧密钥将立即失效。使用旧密钥的 Webhook 请求会返回 401，请及时更新为新密钥。")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("取消")}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => act.mutate({ verb: "rotate-key", done: tr("已更换密钥") })}>{tr("更换")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function EditAutomation({ id }: { id: string }) {
  const detail = useQuery(automationQuery(id))
  if (detail.error) return <LoadError title={tr("自动化加载失败")} error={detail.error} />
  if (!detail.data) return <DetailSkeleton />
  return <AutomationForm initial={detail.data} />
}

// One trigger in the form: a schedule as fields (or its rule verbatim when the fields cannot say
// it), a GitHub repository and event, a Feishu Base table and field, or a webhook of its own.
type Draft =
  | { key: number; type: "schedule"; schedule: Schedule | null; rrule: string; tz: string }
  | { key: number; type: "github"; repo: string; event: string; action: string }
  | { key: number; type: "custom" }
  | { key: number; type: "feishu_base"; base: string; table: string; watched_field: string; extra: Record<string, unknown> }
let draftKey = 1
const draftOf = (t: CoreTrigger, zone: string): Draft => {
  const key = draftKey++
  if (t.type === "schedule") { const rrule = String((t as { rrule: string }).rrule); return { key, type: "schedule", schedule: parseRule(rrule), rrule, tz: zoneOf(rrule) ?? zone } }
  if (t.type === "github") { const g = t as { repo: string; event: string; action?: string }; return { key, type: "github", repo: g.repo, event: g.event, action: g.action ?? "" } }
  if (t.type === "feishu_base") { const { base, table, watched_field, ...extra } = t as { base: string; table: string; watched_field: string }; return { key, type: "feishu_base", base, table, watched_field, extra } }
  return { key, type: "custom" }
}
// A new schedule runs on the zone core reads the person's clock in: their own, else the org's.
const zoneFor = (me: Me) => me.user.timezone || me.org_timezone || me.default_timezone || localZone()
const blankSchedule = (zone: string): Draft => ({ key: draftKey++, type: "schedule", schedule: { freq: "weekdays", days: [1], date: 1, time: "09:00" }, rrule: "", tz: zone })
const toCore = (d: Draft): CoreTrigger =>
  d.type === "schedule" ? { type: "schedule", rrule: d.schedule ? buildRule(d.schedule, d.tz) : d.rrule.trim() }
    : d.type === "github" ? { type: "github", repo: d.repo.trim(), event: d.event.trim(), ...(d.action.trim() ? { action: d.action.trim() } : {}) }
    : d.type === "feishu_base" ? { ...d.extra, type: "feishu_base", base: d.base.trim(), table: d.table.trim(), watched_field: d.watched_field.trim() }
    : { type: "custom" }
const DEFAULT_MODEL = "__default__"

function AutomationForm({ initial }: { initial?: AutomationDetail }) {
  const queries = useQueryClient()
  const zone = zoneFor(useSession().me)
  const access = useQuery(automationsListQuery)
  const githubEvents = githubTriggerEvents(access.data?.github_app_events)
  const models: ModelAccess | undefined = initial ?? access.data
  const mcps = useQuery({ queryKey: ["automations", "mcp-options"], queryFn: () => api<{ resources: McpOption[]; builtin_tools?: BuiltinOption[] }>("/api/automations/mcp-options") })
  const [title, setTitle] = React.useState(initial?.title ?? "")
  const [goal, setGoal] = React.useState(initial?.goal ?? "")
  const [triggers, setTriggers] = React.useState<Draft[]>(() => initial ? initial.triggers.map((t) => draftOf(t, zone)) : [blankSchedule(zone)])
  const [model, setModel] = React.useState(initial?.model_override ?? DEFAULT_MODEL)
  const [scope, setScope] = React.useState<string[] | null>(initial ? initial.mcp_scope : null)
  const [builtins, setBuiltins] = React.useState<string[] | null>(initial?.builtin_scope ?? null)
  const [filter, setFilter] = React.useState(initial?.webhook_filter ?? "")
  const [maxPerHour, setMaxPerHour] = React.useState(() => String(maxRuns(initial?.rate_limit) ?? ""))
  const [tried, setTried] = React.useState(false)
  // Every field the save sends, so changing only a trigger, the model or the scope is guarded too.
  const snapshot = () => JSON.stringify({ title, goal, t: triggers.map(toCore), model, scope, builtins, filter, maxPerHour })
  const [start] = React.useState(snapshot)
  const guard = useDraftGuard(snapshot() !== start)
  const reason = !title.trim() ? tr("请输入自动化名称") : !goal.trim() ? tr("请描述需要完成的工作") : !triggers.length ? tr("至少添加一个触发条件")
    : triggers.some((t) => t.type === "schedule" && !t.schedule && !t.rrule.trim()) ? tr("时间规则不能为空")
    : triggers.some((t) => t.type === "schedule" && t.schedule?.freq === "weekly" && !t.schedule.days.length) ? tr("每周的触发至少选一天")
    : triggers.some((t) => t.type === "github" && (!/^[^/\s]+\/[^/\s]+$/.test(t.repo.trim()) || !t.event.trim())) ? tr("GitHub 触发需要 owner/name 和事件")
    : triggers.some((t) => t.type === "feishu_base" && (!t.base.trim() || !t.table.trim() || !t.watched_field.trim())) ? tr("多维表格触发需要链接、数据表和字段") : undefined
  const save = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = { title: title.trim(), instructions: goal.trim(), triggers: triggers.map(toCore), mcp_scope: scope, webhook_filter: filter.trim(), max_runs_per_hour: Number(maxPerHour) || 0 }
      // Sent only when the core offers the choice, so an older core is not handed a field it does not know.
      if (builtinOptions.length) body.builtin_scope = builtins
      if (models?.can_choose_model) body.model = model === DEFAULT_MODEL ? null : model
      return initial ? api<{ id: string }>(path(initial.id), { method: "PATCH", body }) : api<{ id: string }>("/api/automations", { method: "POST", body })
    },
    onSuccess: (r) => guard.commit(() => { toast.success(initial ? tr("已保存") : tr("自动化已创建"), { description: title.trim() }); navigate(`automations/${r.id}`) }),
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["automations"] }),
  })
  const set = (key: number, patch: Partial<Draft>) => setTriggers((all) => all.map((t) => t.key === key ? { ...t, ...patch } as Draft : t))
  const hasCustom = triggers.some((t) => t.type === "custom")
  const options = mcps.data?.resources ?? []
  const builtinOptions = mcps.data?.builtin_tools ?? []
  return (
    <div className="flex flex-col gap-6">
      <TopBar slot="actions"><EditActions saveLabel={initial ? tr("保存") : tr("创建")} onCancel={() => guard.discard(() => navigate(initial ? `automations/${initial.id}` : "automations"))} onSave={() => save.mutate()} onBlocked={() => setTried(true)} reason={reason ?? (save.isPending ? tr("保存中…") : undefined)} /></TopBar>
      {/* The same page as the automation's own: what it does and its triggers on the page, each
          trigger a pale block; its settings at the right, each field labelled as on the left. */}
      <DetailGrid className="gap-x-12 gap-y-8" contentClassName="gap-8" aside={
        <Facts>
          {models?.can_choose_model && <Field>
            <FieldLabel>{tr("模型")}</FieldLabel>
            <MenuSelect value={model} onValueChange={setModel} label={tr("模型")} className="w-full" options={[
              { value: DEFAULT_MODEL, label: tr("跟随默认（{0}）", [models.automation_default_model_display_name]) },
              ...models.automation_models.map((m) => ({ value: m.id, label: m.display_name })),
              ...(initial?.model_override && !models.automation_models.some((m) => m.id === initial.model_override) ? [{ value: initial.model_override, label: tr("{0}（不可用）", [initial.model_display_name]) }] : []),
            ]} />
          </Field>}
          <Field>
            <FieldLabel>{tr("允许使用的 MCP")}</FieldLabel>
            <MenuSelect value={scope === null ? "all" : "some"} onValueChange={(v) => setScope(v === "all" ? null : scope ?? [])} label={tr("允许使用的 MCP")} className="w-full" options={[{ value: "all", label: tr("所有已接入的") }, { value: "some", label: tr("只用选中的") }]} />
            {scope !== null && <div className="flex flex-col gap-2 pt-1">
              {options.length ? options.map((o) => <label key={o.resource_id} className="flex items-center gap-2 text-sm">
                <Checkbox checked={scope.includes(o.resource_id)} onCheckedChange={(v) => setScope(v ? [...scope, o.resource_id] : scope.filter((x) => x !== o.resource_id))} />{o.title}
              </label>) : <span className="text-xs text-muted-foreground">{tr("还没接入任何 MCP。")}</span>}
            </div>}
          </Field>
          {builtinOptions.length > 0 && <Field>
            <FieldLabel>{tr("允许使用的 Stevin Tools")}</FieldLabel>
            <MenuSelect value={builtins === null ? "all" : "some"} onValueChange={(v) => setBuiltins(v === "all" ? null : builtins ?? [])} label={tr("允许使用的 Stevin Tools")} className="w-full" options={[{ value: "all", label: tr("跟随工作区配置") }, { value: "some", label: tr("只用选中的") }]} />
            {builtins !== null && <div className="flex flex-col gap-2 pt-1">
              {builtinOptions.map((o) => <label key={o.name} className="flex items-center gap-2 text-sm">
                <Checkbox checked={builtins.includes(o.name)} onCheckedChange={(v) => setBuiltins(v ? [...builtins, o.name] : builtins.filter((x) => x !== o.name))} />{builtinLabel(o.name)}
              </label>)}
              <span className="text-xs text-muted-foreground">{tr("工作区级别已停用的工具，即使在此勾选也不会生效。")}</span>
            </div>}
          </Field>}
          <Field>
            <FieldLabel htmlFor="a-max">{tr("每小时最多运行")}</FieldLabel>
            {(() => {
              const hasEventTrigger = triggers.some((t) => t.type !== "schedule")
              const usesDefault = hasEventTrigger && !(Number(maxPerHour) > 0)
              return <>
                <Input id="a-max" inputMode="numeric" value={maxPerHour} onChange={(e) => setMaxPerHour(e.target.value.replace(/\D/g, ""))} placeholder={hasEventTrigger ? tr("默认 20 次") : tr("不限")} />
                <FieldDescription className="text-xs">{usesDefault ? tr("事件触发、手动运行和重试每 60 分钟合计最多 20 次，超出后会跳过。定时运行不计入。") : tr("超出频率上限的触发事件将被自动跳过。")}</FieldDescription>
              </>
            })()}
          </Field>
        </Facts>
      }>
        {/* The name heads the main column, level with 模型 at the right. */}
        <DetailHead title={title || tr("新建自动化")}
          editTitle={{ value: title, onChange: setTitle, label: tr("自动化名称"), showLabel: true, placeholder: tr("输入自动化名称"), invalid: tried && !title.trim(), field: true }} />
        <Field data-invalid={tried && !goal.trim() || undefined}>
          <FieldLabel htmlFor="a-goal">{tr("执行指令")}</FieldLabel>
          <Textarea id="a-goal" value={goal} onChange={(e) => setGoal(e.target.value)} aria-invalid={tried && !goal.trim() || undefined} className="max-h-96 min-h-32" placeholder={tr("例如：汇总昨天新开的 issue，按模块分组发给我。")} />
          {tried && !goal.trim() ? <FieldError>{tr("请描述需要完成的工作")}</FieldError> : <FieldDescription>{tr("Stevin 每次运行时都会执行这些指令。你可以在「运行记录」中查看结果。")}</FieldDescription>}
        </Field>
        <Section title={tr("触发条件")} hint={triggers.length > 1 ? tr("满足任意一个就运行") : undefined} action={
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button size="sm" variant="outline"><Plus data-icon="inline-start" />{tr("添加触发")}</Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setTriggers((t) => [...t, blankSchedule(zone)])}><CalendarClock />{tr("按时间")}</DropdownMenuItem>
                <DropdownMenuItem disabled={access.isPending} onSelect={() => setTriggers((t) => [...t, { key: draftKey++, type: "github", repo: "", event: githubEvents.includes("issues") ? "issues" : githubEvents[0] ?? "", action: "" }])}><GitBranch />GitHub</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setTriggers((t) => [...t, { key: draftKey++, type: "feishu_base", base: "", table: "", watched_field: "", extra: {} }])}><Table2 />{tr("多维表格")}</DropdownMenuItem>
                {!hasCustom && <DropdownMenuItem onSelect={() => setTriggers((t) => [...t, { key: draftKey++, type: "custom" }])}><Webhook />Webhook</DropdownMenuItem>}
              </DropdownMenuContent>
            </DropdownMenu>
          }>
          {triggers.map((t) => <TriggerEditor key={t.key} t={t} githubEvents={githubEvents} onChange={(patch) => set(t.key, patch)} onRemove={() => setTriggers((all) => all.filter((x) => x.key !== t.key))} />)}
          {!triggers.length && <Panel className="py-6 text-center text-muted-foreground">{tr("还没有触发条件。")}</Panel>}
        </Section>
        {hasCustom && <Field>
          <FieldLabel htmlFor="a-filter">{tr("Webhook 过滤")}</FieldLabel>
          <Input id="a-filter" value={filter} onChange={(e) => setFilter(e.target.value)} className="font-mono text-sm" placeholder={'"status":\\s*"failed"'} />
          <FieldDescription>{tr("只处理请求体匹配这个正则的事件；留空则全部处理。")}</FieldDescription>
        </Field>}
      </DetailGrid>
    </div>
  )
}

function TriggerEditor({ t, githubEvents, onChange, onRemove }: { t: Draft; githubEvents: readonly string[]; onChange: (patch: Partial<Draft>) => void; onRemove: () => void }) {
  const Icon = KIND_ICON[t.type] ?? Zap
  const repos = useQuery({ queryKey: ["automations", "github-repos"], queryFn: () => api<{ repos: string[] | { full_name: string }[]; error?: string }>("/api/automations/github-repos"), enabled: t.type === "github", staleTime: 300_000 })
  const repoNames = (repos.data?.repos ?? []).map((r) => typeof r === "string" ? r : r.full_name)
  return (
    <Panel className="flex flex-col gap-3 pt-2 pb-4">
      <div className="flex min-h-8 items-center gap-2 text-sm font-medium"><Icon className="size-4 text-muted-foreground" />{KIND_LABEL[t.type]}
        <Button variant="ghost" size="icon-sm" className="ml-auto text-muted-foreground" aria-label={tr("移除这个触发")} onClick={onRemove}><X /></Button>
      </div>
      {t.type === "schedule" && (t.schedule ? <>
        <ScheduleFields s={t.schedule} tz={t.tz} onChange={(schedule) => onChange({ schedule })} onRaw={() => onChange({ schedule: null, rrule: buildRule(t.schedule!, t.tz) })} />
        <ScheduleSummary rrule={buildRule(t.schedule, t.tz)} />
      </>
        : <Field>
          <FieldLabel htmlFor={`schedule-rule-${t.key}`}>{tr("自定义重复规则")}</FieldLabel>
          <Textarea id={`schedule-rule-${t.key}`} value={t.rrule} onChange={(e) => onChange({ rrule: e.target.value })}
            aria-describedby={`schedule-example-${t.key}`} spellCheck={false} className="min-h-20 font-mono text-xs md:text-xs" />
          <div id={`schedule-example-${t.key}`} className="grid gap-1.5">
            <FieldDescription className="text-xs">{tr("示例：每天上午 9:00（{0}）运行。", [t.tz])}</FieldDescription>
            <pre className="rounded-md bg-muted px-3 py-2 font-mono text-xs whitespace-pre-wrap wrap-anywhere text-muted-foreground">{buildRule({ freq: "daily", days: [], date: 1, time: "09:00" }, t.tz)}</pre>
          </div>
          <RuleCheck rrule={t.rrule} />
          <VisualBack rrule={t.rrule} onBack={(schedule, tz) => onChange({ schedule, tz })} />
          <ScheduleSummary rrule={t.rrule} />
        </Field>)}
      {t.type === "github" && <FieldGroup className="grid gap-3 sm:grid-cols-3">
        <Field className="sm:col-span-2">
          <FieldLabel htmlFor={`g-repo-${t.key}`}>{tr("仓库")}</FieldLabel>
          <Input id={`g-repo-${t.key}`} list={`g-repos-${t.key}`} value={t.repo} onChange={(e) => onChange({ repo: e.target.value })} placeholder="owner/name" className="font-mono text-sm" />
          <datalist id={`g-repos-${t.key}`}>{repoNames.map((n) => <option key={n} value={n} />)}</datalist>
          {repos.data?.error && <FieldDescription className="text-xs">{repos.data.error}</FieldDescription>}
        </Field>
        <Field>
          <FieldLabel>{tr("事件")}</FieldLabel>
          <MenuSelect value={t.event} onValueChange={(event) => onChange({ event })} label={tr("事件")} className="w-full" options={[...new Set([...githubEvents, t.event].filter(Boolean))].map((e) => ({ value: e, label: e }))} />
        </Field>
        <Field className="sm:col-span-3">
          <FieldLabel htmlFor={`g-act-${t.key}`}>{tr("动作")}<span className="font-normal text-muted-foreground">{tr("（选填）")}</span></FieldLabel>
          <Input id={`g-act-${t.key}`} value={t.action} onChange={(e) => onChange({ action: e.target.value })} placeholder="opened" className="font-mono text-sm" />
        </Field>
      </FieldGroup>}
      {t.type === "feishu_base" && <FieldGroup className="gap-3">
        <Field><FieldLabel htmlFor={`b-base-${t.key}`}>{tr("多维表格链接")}</FieldLabel><Input id={`b-base-${t.key}`} value={t.base} onChange={(e) => onChange({ base: e.target.value })} placeholder="https://….feishu.cn/base/…" /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field><FieldLabel htmlFor={`b-table-${t.key}`}>{tr("数据表")}</FieldLabel><Input id={`b-table-${t.key}`} value={t.table} onChange={(e) => onChange({ table: e.target.value })} /></Field>
          <Field><FieldLabel htmlFor={`b-field-${t.key}`}>{tr("监听字段")}</FieldLabel><Input id={`b-field-${t.key}`} value={t.watched_field} onChange={(e) => onChange({ watched_field: e.target.value })} /></Field>
        </div>
        <FieldDescription className="text-xs">{tr("这个字段有了值就运行一次。")}</FieldDescription>
      </FieldGroup>}
      {t.type === "custom" && <p className="text-xs text-muted-foreground">{tr("创建后会有自己的地址和密钥，显示在自动化页面上。")}</p>}
    </Panel>
  )
}

const FREQS: { value: Freq; label: string }[] = [{ value: "daily", label: tr("每天") }, { value: "weekdays", label: tr("工作日") }, { value: "weekly", label: tr("每周") }, { value: "monthly", label: tr("每月") }]
const two = (n: number) => String(n).padStart(2, "0")
const HOURS = Array.from({ length: 24 }, (_, i) => two(i))
const MINUTES = Array.from({ length: 60 }, (_, i) => two(i))
const DATES = Array.from({ length: 31 }, (_, i) => String(i + 1))

// One number out of a short run of them (an hour, a minute, a day of the month), as the shared Select.
function NumberSelect({ value, values, label, onChange, format }: { value: string; values: string[]; label: string; onChange: (v: string) => void; format?: (v: string) => string }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className="w-full min-w-18 font-normal tabular-nums"><SelectValue /></SelectTrigger>
      <SelectContent position="popper" className="max-h-64 min-w-(--radix-select-trigger-width)">
        <SelectGroup>{values.map((v) => <SelectItem key={v} value={v} className="tabular-nums">{format ? format(v) : v}</SelectItem>)}</SelectGroup>
      </SelectContent>
    </Select>
  )
}

const MODE_BUTTON = "-ml-2 w-fit px-2 font-normal text-muted-foreground"

// Back from the rule to frequency and time, only when the rule is one of those.
function VisualBack({ rrule, onBack }: { rrule: string; onBack: (s: Schedule, tz: string) => void }) {
  const parsed = parseRule(rrule)
  return (
    <div className="flex flex-wrap items-center gap-x-3">
      <Button type="button" variant="ghost" size="sm" className={MODE_BUTTON} disabled={!parsed} onClick={() => parsed && onBack(parsed, zoneOf(rrule) ?? localZone())}>{tr("切回可视化")}</Button>
      {!parsed && <FieldDescription className="text-xs">{tr("只有每天、工作日、每周、每月这类规则能切回可视化。")}</FieldDescription>}
    </div>
  )
}

function ScheduleFields({ s, tz, onChange, onRaw }: { s: Schedule; tz: string; onChange: (s: Schedule) => void; onRaw: () => void }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <Field className="w-32"><FieldLabel>{tr("频率")}</FieldLabel><MenuSelect value={s.freq} onValueChange={(v) => onChange({ ...s, freq: v as Freq })} label={tr("频率")} className="w-full" options={FREQS} /></Field>
        {s.freq === "monthly" && <Field className="w-24"><FieldLabel>{tr("日期")}</FieldLabel><NumberSelect value={String(s.date)} values={DATES} label={tr("日期")} onChange={(v) => onChange({ ...s, date: Number(v) })} format={(v) => tr("{0} 日", [v])} /></Field>}
        <Field className="w-auto"><FieldLabel>{tr("时间")}</FieldLabel>
          <div className="flex items-center gap-1.5">
            <NumberSelect value={s.time.slice(0, 2)} values={HOURS} label={tr("小时")} onChange={(h) => onChange({ ...s, time: `${h}:${s.time.slice(3, 5)}` })} />
            <span className="text-muted-foreground">:</span>
            <NumberSelect value={s.time.slice(3, 5)} values={MINUTES} label={tr("分钟")} onChange={(m) => onChange({ ...s, time: `${s.time.slice(0, 2)}:${m}` })} />
          </div>
        </Field>
        <span className="pb-2 text-xs text-muted-foreground">{zoneLabel(tz)}</span>
      </div>
      {s.freq === "weekly" && <div className="flex flex-wrap gap-1.5" role="group" aria-label={tr("星期")}>
        {DAY_LABEL.map((d, i) => { const on = s.days.includes(i + 1); return <Button key={d} type="button" size="sm" variant={on ? "default" : "outline"} aria-pressed={on} className="w-9" onClick={() => onChange({ ...s, days: on ? s.days.filter((x) => x !== i + 1) : [...s.days, i + 1] })}>{d}</Button> })}
      </div>}
      <Button type="button" variant="ghost" size="sm" className={MODE_BUTTON} onClick={onRaw}>{tr("自定义规则")}</Button>
    </div>
  )
}

function ScheduleSummary({ rrule }: { rrule: string }) {
  const text = recurrenceText(rrule)
  if (!text) return null
  const schedule = parseRule(rrule)
  const tz = zoneOf(rrule)
  const next = schedule && tz ? nextRun(schedule, tz) : null
  const formatted = next && tz
    ? new Intl.DateTimeFormat(lang === "en" ? "en-US" : "zh-CN", {
      timeZone: tz,
      month: "short",
      day: "numeric",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(next)
    : null
  return <FieldDescription className="text-xs text-muted-foreground">{text}{formatted && <><br />{tr("下次：{0}", [formatted])}</>}</FieldDescription>
}

// A hand-written rule, checked by core's own parser (POST /api/automations/validate-schedule,
// which provisions nothing) a moment after typing stops, so a bad one is known before saving.
function RuleCheck({ rrule }: { rrule: string }) {
  const [settled, setSettled] = React.useState(rrule.trim())
  React.useEffect(() => { const t = setTimeout(() => setSettled(rrule.trim()), 500); return () => clearTimeout(t) }, [rrule])
  const check = useQuery({
    queryKey: ["automations", "validate-schedule", settled],
    queryFn: () => api("/api/automations/validate-schedule", { method: "POST", body: { rrule: settled } }).then(() => true, (e) => { if (e instanceof ApiError && e.status === 400) return false; throw e }),
    enabled: !!settled, staleTime: Infinity, retry: false,
  })
  if (!settled || settled !== rrule.trim() || check.data === undefined) return null
  return check.data
    ? <FieldDescription className="text-success">{tr("规则有效")}</FieldDescription>
    : <FieldDescription className="text-destructive">{tr("这条规则无法识别，保存会失败。")}</FieldDescription>
}
