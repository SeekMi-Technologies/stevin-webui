// Runs, of one automation or of all of them.
import { parseUrlList, serializeUrlList, useUrlState } from "@/lib/url-state"
import * as React from "react"
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query"
import { Eye, MessageCircle, Plus, RotateCw } from "lucide-react"
import { toast } from "@/lib/toast"
import { openDetail } from "@/components/detail"
import { ActiveFilters, filterChips, ListFilterSort, ListIcons, ListSearch, ListToolbar, useListTools } from "@/components/list-toolbar"
import { FillerRows, MAIN_LIST_PAGE_SIZE, OpenableTableRow, RowMenu, RUN_FIT, RUN_REST, TablePager, usePaged, RUN_TABLE, ListTable } from "@/components/page-table"
import { NoMatch, SegmentEmpty, PageEmpty } from "@/components/list-states"
import { StatusBadge } from "@/components/status"
import { Button } from "@/components/ui/button"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { tr } from "@/i18n"
import { api, errorText } from "@/lib/api"
import { automationsListQuery } from "@/lib/page-queries"
import { automationEventsPollInterval } from "@/lib/polling"
import { type CoreAutomation, type EventRow, type Events } from "@/lib/automations"
import { navigate } from "@/lib/router"
import { cn } from "@/lib/utils"
import { whenExact } from "@/lib/time"
import { When } from "@/components/when"
import { useSession } from "@/session"
import { ListSkeleton, LoadError } from "@/components/list-states"
import { eventsQuery, path } from "@/components/automation-shared"

export type AggregatedRun = {
  key: string
  automationId: string
  automationTitle: string
  row: EventRow
  atMs: number
}

const OK_OUTCOMES = new Set(["delivered", "silent"])
const OUTCOME_ORDER = ["delivered", "silent", "failed", "running", "skipped", "stopped", "rejected"] as const

export function AutomationRunsBoard({
  runs,
  automations,
  showAutomation = false,
  canWrite,
  isInitialLoading,
  isRefreshing,
  onRefresh,
  empty,
  persistUrl = false,
  searchBox = true,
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
  // Off where the page above already has a search over the same ?q=.
  searchBox?: boolean
}) {
  const queries = useQueryClient()
  const canOpen = useSession().visible("sessions")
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
    mutationFn: ({ automationId, sessionId }: { automationId: string; sessionId: string }) =>
      api(`${path(automationId)}/runs/${encodeURIComponent(sessionId)}/retry`, { method: "POST" }),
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
                {searchBox && <ListSearch value={tools.q} onChange={tools.setQ} label={tr("搜索运行记录")} />}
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
              const openTarget = r.session_id && canOpen
                ? () => navigate(`sessions/${encodeURIComponent(r.session_id)}`)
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
                              onSelect: () => retryRun.mutate({ automationId: item.automationId, sessionId: r.session_id }),
                            }]
                          : []),
                        ...(r.session_id && canOpen
                          ? [{ label: tr("查看运行"), icon: MessageCircle, href: `/sessions/${encodeURIComponent(r.session_id)}` }]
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

export function LiveAutomationRuns({ searchBox }: { searchBox?: boolean }) {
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
          key: `${a.id}-${row.session_id || rIdx}-${row.at}`,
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
        searchBox={searchBox}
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

const OUTCOME: Record<string, { tone: "ok" | "info" | "warn" | "bad" | "idle" | "running"; label: string }> = {
  delivered: { tone: "ok", label: tr("已生成结果") },
  silent: { tone: "idle", label: tr("无需汇报") },
  failed: { tone: "bad", label: tr("失败") },
  skipped: { tone: "idle", label: tr("已跳过") },
  stopped: { tone: "warn", label: tr("已停止") },
  running: { tone: "running", label: tr("进行中") },
  rejected: { tone: "warn", label: tr("已拒收") },
}
// A run's summary on one line: Markdown's marks off, a link down to its words.
const plain = (md: string) => md.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/(\*\*|__|`)/g, "").replace(/^\s*(#{1,6}|[-*>])\s+/gm, "").replace(/\s+/g, " ").trim()
