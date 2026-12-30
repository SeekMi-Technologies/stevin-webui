// The automations page on core's data (console/routers/automations.py). The list is
// GET /api/automations; an automation's page reads GET /api/automations/{id} and its events
// (/events: the window's counts, then the recent runs and refusals). Create and edit share one
// form whose fields are the agent tool's own (title, instructions, triggers, model, MCP scope,
// webhook filter, max runs per hour). Run now, retry a run, rotate the webhook key and cancel are
// buttons on the page. Core has no pause: an automation runs until it is cancelled.
import { parseUrlList, serializeUrlList, useUrlState } from "@/lib/url-state"
import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ChevronRight, Copy, Eye, KeyRound, Pencil, Play, Plus, Server, Trash2, Zap } from "lucide-react"
import { toast } from "@/lib/toast"
import { DetailGrid, DetailHead, DetailTabs, Facts, FactTag, HeadMore, InfoPanel, openDetail, Panel, PanelRow, Prop, Section, useListed } from "@/components/detail"
import { Markdown } from "@/components/markdown"
import { RunStrip, RunStripHelp } from "@/components/run-strip"
import { ActiveFilters, byName, filterChips, ListFilterSort, ListIcons, ListSearch, ListToolbar, useListTools } from "@/components/list-toolbar"
import { ItemFacts, ItemList, ItemRow, MAIN_LIST_PAGE_SIZE, RowMenu, TablePager, usePaged } from "@/components/page-table"
import { InlineEmpty, NoMatch, SegmentEmpty, PageEmpty } from "@/components/list-states"
import { LogoTile } from "@/components/logo-tile"
import { StatusBadge } from "@/components/status"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { tr } from "@/i18n"
import { api, ApiError, errorText } from "@/lib/api"
import { automationsListQuery } from "@/lib/page-queries"
import { automationEventsPollInterval } from "@/lib/polling"
import { readableGoal, zoneOf, type CoreAutomation, type CoreTrigger } from "@/lib/automations"
import { githubFields, triggerText, triggersSummary } from "@/lib/trigger-copy"
import { useSlackUserName } from "@/lib/people"
import { navigate } from "@/lib/router"
import { lazyPage } from "@/lib/lazy-page"
import { when, whenExact } from "@/lib/time"
import { When } from "@/components/when"
import { useSession, warm } from "@/session"
import { zoneLabel, zoneName } from "@/lib/timezones"
import { ListSkeleton, LoadError } from "@/components/list-states"
import { DetailSkeleton } from "@/components/detail"
import { AutomationForm } from "@/components/automation-form"
import { type AggregatedRun, AutomationRunsBoard, LiveAutomationRuns } from "@/components/automation-runs"
import { automationQuery, builtinLabel, count, eventDriven, eventsQuery, KIND_ICON, KIND_LABEL, kindOf, maxRuns, path, stripDays, zoneFor } from "@/components/automation-shared"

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
            return (
              <ItemRow key={a.id} onOpen={() => openDetail("automations", a.id)} onIntent={() => { warm(automationQuery(a.id)); warm(eventsQuery(a.id)) }}
                media={<LogoTile><Icon /></LogoTile>} title={a.title} mobileMeta={warning ?? meta}
                meta={meta}
                // No column heads: the strip says what it is on hover.
                status={<ItemFacts>
                  <span className="w-44 max-sm:w-9" title={tr("近 30 天")}><RunStrip days={stripDays(a.spark)} /></span>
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

const RunsChart = lazyPage(() => import("@/components/runs-chart").then((m) => m.RunsChart))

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
          key: `${a.id}-${row.session_id || rIdx}-${row.at}`,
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
              {/* One line each, so every row is as high; where it happens is whole on the second. */}
              <span className="min-w-0 flex-1">
                <span title={triggerText(t)} className="block truncate">{triggerText(t)}</span>
                <span className="block truncate text-xs text-muted-foreground">{[KIND_LABEL[t.type] ?? t.type, t.type === "github" && githubFields(t).repo].filter(Boolean).join(" · ")}</span>
              </span>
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
              <React.Suspense fallback={<Skeleton className="h-36 w-full" />}><RunsChart days={days} /></React.Suspense>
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
