// The automations page on core's data (console/routers/automations.py). The list is
// GET /api/automations; an automation's page reads GET /api/automations/{id} and its events
// (/events: the window's counts, then the recent runs and refusals). Create and edit share one
// form whose fields are the agent tool's own (title, instructions, triggers, model, MCP scope,
// webhook filter, max runs per hour). Run now, retry a run, rotate the webhook key and cancel are
// buttons on the page. Core has no pause: an automation runs until it is cancelled.
import { parseUrlList, serializeUrlList, useUrlState } from "@/lib/url-state"
import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { CalendarClock, CalendarIcon, ChevronRight, Copy, Eye, GitBranch, KeyRound, MessageCircle, Pencil, Play, Plus, RotateCw, Server, Table2, Trash2, Webhook, X, Zap } from "lucide-react"
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"
import { toast } from "@/lib/toast"

import { DetailGrid, DetailHead, DetailTabs, EditActions, Facts, FactTag, HeadIcon, HeadMore, InfoPanel, openDetail, Panel, PanelRow, Prop, Section, useListed } from "@/components/detail"
import { useDraftGuard } from "@/components/draft-guard"
import { Markdown } from "@/components/markdown"
import { MenuSelect } from "@/components/menu-select"
import { RunStrip, RunStripHelp } from "@/components/run-strip"
import { byName, FillerRows, InlineEmpty, ItemFacts, ItemList, ItemRow, ListFilterSort, ListIcons, ListSearch, ListToolbar, LogoTile, NoMatch, SegmentEmpty, PageEmpty, RowMenu, RUN_FIT, RUN_REST, TablePager, useListTools, usePaged, RUN_TABLE, ListTable } from "@/components/page-table"
import { StatusBadge } from "@/components/status"
import { TopBar } from "@/components/top-bar"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { DAY_LABEL } from "@/data"
import { lang, tr } from "@/i18n"
import { api, ApiError, errorText, type Me } from "@/lib/api"
import { automationsListQuery } from "@/lib/page-queries"
import { buildRule, localZone, parseRule, zoneOf, type AutomationDetail, type BuiltinOption, type CoreAutomation, type CoreTrigger, type Events, type McpOption, type ModelAccess, type RuleFreq, type RulePlan } from "@/lib/automations"
import { triggerText, triggersSummary } from "@/lib/trigger-copy"
import { navigate } from "@/lib/router"
import { cn } from "@/lib/utils"
import { when, whenExact } from "@/lib/time"
import { When } from "@/components/when"
import { useSession, warm } from "@/session"
import { nowIn, todayIn, zoneChoices, zoneLabel } from "@/lib/timezones"
import { ListSkeleton, LoadError } from "@/components/page-table"
import { DetailSkeleton } from "@/components/detail"
import { zhCN } from "react-day-picker/locale"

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
  return <LiveAutomationList />
}

// The tools an automation may narrow, in the person's words; a name this page does not know shows as itself.
function builtinLabel(name: string) {
  return name === "search_web" ? tr("搜索网页") : name === "fetch_web" ? tr("读取网页") : name
}

function LiveAutomationList() {
  const { can } = useSession()
  const list = useQuery({ ...automationsListQuery, refetchInterval: 15_000 })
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
  const paged = usePaged(tools.rows, `${kindKey}|${tools.key}`)
  useListed("automations", tools.rows.map((a) => `/automations/${a.id}`))
  const write = can("tasks:write")
  const [running, setRunning] = React.useState<CoreAutomation | null>(null)
  const [cancelling, setCancelling] = React.useState<CoreAutomation | null>(null)
  if (list.error && !list.data) return (
    <LoadError title={tr("自动化加载失败")} error={list.error} retry={() => void list.refetch()} />
  )
  return (
    <div className="flex flex-col gap-4">
      <ListToolbar loading={!list.data}>
        <ListIcons>
          <ListSearch value={tools.q} onChange={tools.setQ} label={tr("搜索自动化")} />
          <ListFilterSort
            sort={{ label: tr("排序|成员列表"), value: tools.sort, options: byName((a: CoreAutomation) => a.title), onValueChange: tools.setSort }}
            menus={[{
              label: tr("触发方式"),
              values: kinds,
              options: filterOptions,
              onValuesChange: setKinds,
              isDefault: kinds.length === 0,
            }]}
            onClear={() => setKinds([])}
          />
          <RunStripHelp />
        </ListIcons>
        {write && <Button aria-label={tr("新建自动化")} onClick={() => navigate("automations/new")}><Plus data-icon="inline-start" className="max-sm:m-0" /><span className="max-sm:hidden">{tr("新建|自动化")}</span></Button>}
      </ListToolbar>
      {!list.data ? <ListSkeleton meta="w-32" /> : items.length === 0 ? (
        <PageEmpty title={tr("还没有自动化")} description={tr("让 Stevin 按时间或事件自动做事：在这里新建，或在聊天里告诉它。")}>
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
            const warning = a.stalled ? tr("已停止触发") : a.missed_at ? tr("错过 {0}", [when(a.missed_at)]) : undefined
            return (
              <ItemRow key={a.id} onOpen={() => openDetail("automations", a.id)} onIntent={() => { warm(automationQuery(a.id)); warm(eventsQuery(a.id)) }}
                media={<LogoTile><Icon /></LogoTile>} title={a.title} mobileMeta={warning}
                meta={a.triggers.length ? triggersSummary(a.triggers) : undefined}
                // No column heads: the strip says what it is on hover.
                status={<ItemFacts>
                  <span className="w-44 max-md:hidden" title={tr("近 30 天")}><RunStrip days={stripDays(a.spark)} /></span>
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
    onSuccess: () => { toast.success(tr("已开始运行"), { description: a!.title }); setContext(""); onOpenChange(false) },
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
            <FieldDescription className="text-xs">{tr("这次运行没有真正的事件。可以写下它本该带来的内容（比如哪个 issue、改了什么），Stevin 会据此处理；留空也行。")}</FieldDescription>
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
  delivered: { tone: "ok", label: tr("已送达") },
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
  const events = useQuery({ ...eventsQuery(id), refetchInterval: 10_000 })
  const [running, setRunning] = React.useState(false)
  const [cancelling, setCancelling] = React.useState(false)
  const [rotating, setRotating] = React.useState(false)
  const [showKey, setShowKey] = React.useState(false)
  const [showGoal, setShowGoal] = React.useState(false)
  const [tab, setTab] = React.useState<"overview" | "runs">("overview")
  const paged = usePaged(events.data?.rows ?? [])
  const act = useMutation({
    mutationFn: ({ verb }: { verb: string; done?: string }) => api<{ secret?: string }>(`${path(id)}/${verb}`, { method: "POST" }),
    onSuccess: (r, { done }) => { if (done) toast.success(done); if (r?.secret) setShowKey(true) },
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["automations"] }),
  })
  const a = detail.data
  if (detail.error && !a) return (
    <LoadError title={detail.error instanceof ApiError && detail.error.status === 404 ? tr("没有这个自动化") : tr("自动化加载失败")} error={detail.error} />
  )
  if (!a) return <DetailSkeleton />
  const Icon = KIND_ICON[kindOf(a)] ?? Zap
  const copy = async (text: string) => { try { await navigator.clipboard.writeText(text); toast.success(tr("已复制")) } catch { toast.error(tr("复制失败，请重试")) } }
  const rows = paged.rows
  const limit = maxRuns(a.rate_limit)
  const stats = events.data?.stats
  const days = (events.data?.daily ?? []).map((d) => ({ date: String(d.day).slice(5).replace("-", "/"), ok: count(d, "succeeded"), failed: count(d, "failed"), skipped: count(d, "skipped") + count(d, "rejected") }))
  const longGoal = a.goal.length > 200 || a.goal.split("\n").length > 4
  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media={<Icon className="size-5" />}
        title={a.title}
        meta={<><span>{KIND_LABEL[kindOf(a)] ?? tr("自动化")}</span><span title={a.last_run_at ? whenExact(a.last_run_at) : undefined}>{a.last_run_at ? tr("上次运行 {0}", [when(a.last_run_at)]) : tr("还没运行过")}</span></>}
        status={a.stalled ? { tone: "warn", label: tr("已停止触发") } : { tone: "ok", label: tr("运行中") }}
        actions={a.can_write ? <>
          <HeadIcon label={tr("立即运行")} onClick={() => setRunning(true)}><Play /></HeadIcon>
          <HeadMore>
            <DropdownMenuItem onSelect={() => navigate(`automations/${a.id}/edit`)}><Pencil />{tr("编辑")}</DropdownMenuItem>
            {a.address && a.triggers.some((t) => t.type === "custom") && <DropdownMenuItem onSelect={() => setRotating(true)}><KeyRound />{tr("更换密钥")}</DropdownMenuItem>}
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => setCancelling(true)}><Trash2 />{tr("删除")}</DropdownMenuItem>
          </HeadMore>
        </> : undefined}
      />
      {/* 概况 is what it does, when, and how it has gone; 运行记录 is every run. */}
      <DetailTabs className="-mt-3 -mb-2" value={tab} onValueChange={setTab} label={tr("自动化")}
        tabs={[{ id: "overview", label: tr("概况") }, { id: "runs", label: tr("运行记录") }]} />
      {tab === "runs" ? (
        <div className="flex flex-col gap-3">
          {events.error && !events.data ? <p className="text-sm text-destructive">{errorText(events.error)}</p>
            : !events.data ? <div role="status" aria-busy="true" aria-label={tr("加载中")} className="flex flex-col gap-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-5 w-full" />)}</div>
            : paged.total === 0 ? <InlineEmpty>{a.can_write ? tr("到了触发时间会自动运行；想先看看效果，点「立即运行」。") : tr("还没运行过。")}</InlineEmpty> : (
              // Pulled up by a row's own padding: the first run's words sit as far under the tabs as the overview's.
              <div className="-mt-3"><ListTable bare className={RUN_TABLE}>
                <TableHeader>
                  <TableRow>
                    <TableHead className={RUN_FIT}>{tr("结果")}</TableHead>
                    <TableHead className={cn(RUN_FIT, "max-sm:hidden")}>{tr("时间")}</TableHead>
                    <TableHead className={RUN_REST}>{tr("摘要")}</TableHead>
                    <TableHead className="w-12"><span className="sr-only">{tr("操作")}</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r, i) => {
                    const o = OUTCOME[r.outcome] ?? { tone: "idle" as const, label: r.outcome }
                    const what = plain(r.what)
                    return (
                      <TableRow key={`${r.at}-${paged.start + i}`}>
                        <TableCell className={RUN_FIT}><StatusBadge tone={o.tone}>{o.label}{r.n > 1 ? ` ×${r.n}` : ""}</StatusBadge></TableCell>
                        {/* When it ran follows how it went, to the minute on every day: a log is read by time. */}
                        <TableCell className={cn(RUN_FIT, "text-muted-foreground! tabular-nums max-sm:hidden")} title={[whenExact(r.at), r.seconds !== null && tr("用时 {0}", [`${r.seconds}s`])].filter(Boolean).join(" · ")}>{whenExact(r.at)}</TableCell>
                        {/* On a phone the time goes under the summary, which then has the row's width. */}
                        <TableCell className={cn(RUN_REST, "text-muted-foreground!")} title={what}><span className="block truncate">{what || "—"}</span><When value={r.at} exact className="block truncate text-xs tabular-nums sm:hidden" /></TableCell>
                        {/* An event that was skipped can be run again; any other run opens its conversation. */}
                        <TableCell className="py-0!">
                          <RowMenu items={r.retryable && a.can_write ? [{ label: tr("重试"), icon: RotateCw, disabled: act.isPending, onSelect: () => act.mutate({ verb: `runs/${encodeURIComponent(r.task_id)}/retry`, done: tr("已重新运行这次事件") }) }]
                            : r.task_id ? [{ label: tr("查看对话"), icon: MessageCircle, href: `/activity/${r.task_id}` }] : []} />
                        </TableCell>
                      </TableRow>
                    )
                  })}
                  <FillerRows paged={paged} cols={4} />
                </TableBody>
              </ListTable></div>
            )}
          {paged.pages > 1 && <TablePager paged={paged} />}
        </div>
      ) : <DetailGrid className="gap-x-12 gap-y-8" aside={
        <Facts>
          <Prop label={tr("上次触发")}><When value={a.last_run_at} none={tr("还没运行过")} /></Prop>
          {a.triggers.some((t) => t.type === "schedule") && <Prop label={tr("时区")}><span>{a.triggers.map((t) => t.type === "schedule" ? zoneOf(String((t as { rrule: string }).rrule)) : null).filter((z): z is string => !!z).map(zoneLabel).join("、")}</span></Prop>}
          <Prop label={tr("模型")}><span>{a.model_display_name}{a.model_uses_default && <span className="text-muted-foreground"> · {tr("跟随默认")}</span>}{!a.model_available && <span className="text-destructive"> · {tr("不可用")}</span>}</span></Prop>
          <Prop label={tr("可用的 MCP")}>
            {a.mcp_scope === null ? <span className="text-muted-foreground">{tr("所有已接入的")}</span>
              : a.mcp_scope.length === 0 ? <span className="text-muted-foreground">{tr("不使用 MCP")}</span>
              : <div className="flex flex-wrap gap-1.5">{a.mcp_scope_resources.map((r) => <FactTag key={r.resource_id}>{r.logo ? <img src={r.logo} alt="" className="size-3.5" /> : <Server />}{r.title}</FactTag>)}</div>}
          </Prop>
          {a.builtin_scope != null && <Prop label={tr("可用的 Stevin Tools")}>
            {a.builtin_scope.length === 0 ? <span className="text-muted-foreground">{tr("不使用 Stevin Tools")}</span>
              : <div className="flex flex-wrap gap-1.5">{a.builtin_scope.map((name) => <FactTag key={name}>{builtinLabel(name)}</FactTag>)}</div>}
          </Prop>}
          {limit ? <Prop label={tr("频率上限")}><span>{tr("每小时最多 {0} 次", [limit])}</span></Prop> : null}
          <Prop label={tr("创建于")}><When value={a.created} /></Prop>
        </Facts>
      }>
        {a.missed_at && <InfoPanel tone="warn" title={tr("错过了一次运行")} body={tr("{0} 本该运行，但当时服务没有在线。错过的不会补跑；需要的话可以立即运行一次。", [whenExact(a.missed_at)])} />}
        {a.stalled && <InfoPanel tone="warn" title={tr("已停止触发")} body={tr("它的触发源已经不再送达事件。检查一下插件或 Webhook 的配置。")} />}
        <div className="flex flex-col items-start gap-2">
          <div className="relative w-full max-w-3xl">
            <Markdown text={a.goal} breaks className={longGoal && !showGoal ? "max-h-36 overflow-hidden" : undefined} />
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
        <Section title={tr("运行情况")} hint={!events.data ? tr("加载中") : [tr("近 {0} 天", [events.data.window_days]), stats?.fires ? stats.success_rate !== null ? tr("{0} 次 · 成功率 {1}%", [stats.fires, stats.success_rate]) : tr("{0} 次", [stats.fires]) : tr("还没运行过")].join(" · ")}
          action={paged.total > 0 ? <Button variant="ghost" size="sm" className="-mr-2 text-muted-foreground" onClick={() => setTab("runs")}>{tr("运行记录")}<ChevronRight data-icon="inline-end" /></Button> : undefined}>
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
            <AlertDialogDescription>{tr("旧密钥立即失效。所有已经指向这个地址的发送方都会收到 401，直到你把新密钥填进去。")}</AlertDialogDescription>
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
type ScheduleDraft = { key: number; type: "schedule"; schedule: RulePlan | null; rrule: string; tz: string; originalRule?: string; editingRule?: boolean }
type Draft =
  | ScheduleDraft
  | { key: number; type: "github"; repo: string; event: string; action: string }
  | { key: number; type: "custom" }
  | { key: number; type: "feishu_base"; base: string; table: string; watched_field: string; extra: Record<string, unknown> }
let draftKey = 1
const draftOf = (t: CoreTrigger, zone: string): Draft => {
  const key = draftKey++
  if (t.type === "schedule") { const rrule = String((t as { rrule: string }).rrule); return { key, type: "schedule", schedule: parseRule(rrule), rrule, tz: zoneOf(rrule) ?? zone, originalRule: rrule } }
  if (t.type === "github") { const g = t as { repo: string; event: string; action?: string }; return { key, type: "github", repo: g.repo, event: g.event, action: g.action ?? "" } }
  if (t.type === "feishu_base") { const { base, table, watched_field, ...extra } = t as { base: string; table: string; watched_field: string }; return { key, type: "feishu_base", base, table, watched_field, extra } }
  return { key, type: "custom" }
}
// A new schedule runs on the zone core reads the person's clock in: their own, else the org's.
const zoneFor = (me: Me) => me.user.timezone || me.org_timezone || me.default_timezone || localZone()
const blankSchedule = (zone: string): Draft => ({ key: draftKey++, type: "schedule", schedule: { freq: "weekdays", every: 1, days: [1], date: 1, time: "09:00", day: "", end: { kind: "never" }, start: "19700101T000000" }, rrule: "", tz: zone })
const scheduleDraftRule = (d: ScheduleDraft, now?: Date): string => {
  const rule = d.schedule ? buildRule(d.schedule, d.tz, now) : d.rrule.trim()
  const original = d.originalRule
  return original !== undefined && original.trim().replace(/\r\n/g, "\n") === rule.replace(/\r\n/g, "\n") ? original : rule
}
const toCore = (d: Draft, now?: Date): CoreTrigger =>
  d.type === "schedule" ? { type: "schedule", rrule: scheduleDraftRule(d, now) }
    : d.type === "github" ? { type: "github", repo: d.repo.trim(), event: d.event.trim(), ...(d.action.trim() ? { action: d.action.trim() } : {}) }
    : d.type === "feishu_base" ? { ...d.extra, type: "feishu_base", base: d.base.trim(), table: d.table.trim(), watched_field: d.watched_field.trim() }
    : { type: "custom" }
const GITHUB_EVENTS = [
  ["push", "推送"],
  ["pull_request", "PR|GitHub 事件名"],
  ["pull_request_review", "PR 审查"],
  ["pull_request_review_comment", "PR 审查评论"],
  ["issues", "Issue|GitHub 事件名"],
  ["issue_comment", "Issue 或 PR 评论"],
  ["release", "发布|GitHub 事件名"],
  ["workflow_run", "工作流运行"],
  ["check_run", "检查运行"],
  ["check_suite", "检查套件"],
  ["create", "新建分支或标签"],
  ["delete", "删除分支或标签"],
  ["deployment_status", "部署状态"],
  ["discussion", "讨论"],
].map(([value, name]) => ({ value, label: <>{tr(name)}<span className="ml-2 font-mono text-xs text-muted-foreground">{value}</span></>, keywords: [tr(name), value] }))
const githubEventOptions = (event: string) => [...GITHUB_EVENTS, ...(event && !GITHUB_EVENTS.some((option) => option.value === event) ? [{ value: event, label: event, keywords: [event] }] : [])]
const DEFAULT_MODEL = "__default__"

function AutomationForm({ initial }: { initial?: AutomationDetail }) {
  const queries = useQueryClient()
  const zone = zoneFor(useSession().me)
  const access = useQuery({ ...automationsListQuery, enabled: !initial })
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
  const snapshot = () => JSON.stringify({ title, goal, t: triggers.map((t) => toCore(t)), model, scope, builtins, filter, maxPerHour })
  const [start] = React.useState(snapshot)
  const guard = useDraftGuard(snapshot() !== start)
  // An expired schedule can coexist with an active Webhook; unrelated edits keep its rule.
  const editedSchedules = triggers.filter((t) => t.type === "schedule").filter((t) => scheduleDraftRule(t) !== t.originalRule)
  const reason = !title.trim() ? tr("请输入自动化名称") : !goal.trim() ? tr("请描述需要完成的工作") : !triggers.length ? tr("至少添加一个触发条件")
    : editedSchedules.some((t) => !t.schedule && !t.rrule.trim()) ? tr("时间规则不能为空")
    : editedSchedules.some((t) => t.schedule?.freq === "weekly" && !t.schedule.days.length) ? tr("每周的触发至少选一天")
    : editedSchedules.some((t) => t.schedule && INTERVAL_FREQS.includes(t.schedule.freq) && (!Number.isInteger(t.schedule.every) || t.schedule.every < 1 || t.schedule.every > 99)) ? tr("间隔要在 1 到 99 之间")
    : editedSchedules.some((t) => t.schedule?.freq === "once" && !t.schedule.day) ? tr("请选择运行日期")
    : editedSchedules.some((t) => t.schedule?.freq === "once" && !!t.schedule.day && `${t.schedule.day}T${t.schedule.time}` <= nowIn(t.tz)) ? tr("运行时间已经过去了")
    : editedSchedules.some((t) => t.schedule?.freq !== "once" && t.schedule?.end.kind === "count" && (!Number.isInteger(t.schedule.end.count) || t.schedule.end.count < 1 || t.schedule.end.count > 999)) ? tr("运行次数要在 1 到 999 之间")
    : editedSchedules.some((t) => t.schedule?.freq !== "once" && t.schedule?.end.kind === "until" && (!t.schedule.end.date || t.schedule.end.date < todayIn(t.tz))) ? tr("结束日期不能早于今天")
    : triggers.some((t) => t.type === "github" && (!/^[^/\s]+\/[^/\s]+$/.test(t.repo.trim()) || !t.event.trim())) ? tr("GitHub 触发需要 owner/name 和事件")
    : triggers.some((t) => t.type === "feishu_base" && (!t.base.trim() || !t.table.trim() || !t.watched_field.trim())) ? tr("多维表格触发需要链接、数据表和字段") : undefined
  const save = useMutation({
    mutationFn: (rules: CoreTrigger[]) => {
      const body: Record<string, unknown> = { title: title.trim(), instructions: goal.trim(), triggers: rules, mcp_scope: scope, webhook_filter: filter.trim(), max_runs_per_hour: Number(maxPerHour) || 0 }
      // Sent only when the core offers the choice, so an older core is not handed a field it does not know.
      if (builtinOptions.length) body.builtin_scope = builtins
      if (models?.can_choose_model) body.model = model === DEFAULT_MODEL ? null : model
      return initial ? api<{ id: string }>(path(initial.id), { method: "PATCH", body }) : api<{ id: string }>("/api/automations", { method: "POST", body })
    },
    onSuccess: (r) => guard.commit(() => { toast.success(initial ? tr("已保存") : tr("自动化已创建"), { description: title.trim() }); navigate(`automations/${r.id}`) }),
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["automations"] }),
  })
  const saveDraft = () => {
    const now = new Date()
    const rules = triggers.map((t) => toCore(t, now))
    if (rules.some((t) => t.type === "schedule" && !t.rrule)) {
      toast.warning(tr("找不到下一次运行时间"))
      return
    }
    // Reconfirm a generated preview if its first occurrence passed before saving.
    const refreshed = triggers.map((t, i) => {
      const rule = rules[i]
      const rrule = rule.type === "schedule" ? rule.rrule : undefined
      return t.type === "schedule" && t.editingRule && t.schedule && typeof rrule === "string" && rrule !== t.rrule ? { ...t, rrule } : t
    })
    if (refreshed.some((t, i) => t !== triggers[i])) {
      setTriggers(refreshed)
      toast.warning(tr("下一次运行时间已更新，请核对规则后再保存。"))
      return
    }
    save.mutate(rules)
  }
  const set = (key: number, patch: Partial<Draft>) => setTriggers((all) => all.map((t) => t.key === key ? { ...t, ...patch } as Draft : t))
  const hasCustom = triggers.some((t) => t.type === "custom")
  const options = mcps.data?.resources ?? []
  const builtinOptions = mcps.data?.builtin_tools ?? []
  return (
    <div className="flex flex-col gap-6">
      <TopBar slot="actions"><EditActions saveLabel={initial ? tr("保存") : tr("创建")} onCancel={() => guard.discard(() => navigate(initial ? `automations/${initial.id}` : "automations"))} onSave={saveDraft} onBlocked={() => setTried(true)} reason={reason ?? (save.isPending ? tr("保存中…") : undefined)} /></TopBar>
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
            <FieldLabel>{tr("可用的 MCP")}</FieldLabel>
            <MenuSelect value={scope === null ? "all" : "some"} onValueChange={(v) => setScope(v === "all" ? null : scope ?? [])} label={tr("可用的 MCP")} className="w-full" options={[{ value: "all", label: tr("所有已接入的") }, { value: "some", label: tr("只用选中的") }]} />
            {scope !== null && <div className="flex flex-col gap-2 pt-1">
              {options.length ? options.map((o) => <label key={o.resource_id} className="flex items-center gap-2 text-sm">
                <Checkbox checked={scope.includes(o.resource_id)} onCheckedChange={(v) => setScope(v ? [...scope, o.resource_id] : scope.filter((x) => x !== o.resource_id))} />{o.title}
              </label>) : <span className="text-xs text-muted-foreground">{tr("还没接入任何 MCP。")}</span>}
            </div>}
          </Field>
          {builtinOptions.length > 0 && <Field>
            <FieldLabel>{tr("可用的 Stevin Tools")}</FieldLabel>
            <MenuSelect value={builtins === null ? "all" : "some"} onValueChange={(v) => setBuiltins(v === "all" ? null : builtins ?? [])} label={tr("可用的 Stevin Tools")} className="w-full" options={[{ value: "all", label: tr("组织开启的全部") }, { value: "some", label: tr("只用选中的") }]} />
            {builtins !== null && <div className="flex flex-col gap-2 pt-1">
              {builtinOptions.map((o) => <label key={o.name} className="flex items-center gap-2 text-sm">
                <Checkbox checked={builtins.includes(o.name)} onCheckedChange={(v) => setBuiltins(v ? [...builtins, o.name] : builtins.filter((x) => x !== o.name))} />{builtinLabel(o.name)}
              </label>)}
              <span className="text-xs text-muted-foreground">{tr("组织关掉的工具，在这里选了也不会带上。")}</span>
            </div>}
          </Field>}
          <Field>
            <FieldLabel htmlFor="a-max">{tr("每小时最多运行")}</FieldLabel>
            <Input id="a-max" inputMode="numeric" value={maxPerHour} onChange={(e) => setMaxPerHour(e.target.value.replace(/\D/g, ""))} placeholder={tr("不限")} />
            <FieldDescription className="text-xs">{tr("事件太多时多出来的会被跳过。")}</FieldDescription>
          </Field>
        </Facts>
      }>
        {/* The name heads the main column, level with 模型 at the right. */}
        <DetailHead title={title || tr("新建自动化")}
          editTitle={{ value: title, onChange: setTitle, label: tr("自动化名称"), showLabel: true, placeholder: tr("输入自动化名称"), invalid: tried && !title.trim(), field: true }} />
        <Field data-invalid={tried && !goal.trim() || undefined}>
          <FieldLabel htmlFor="a-goal">{tr("要做什么")}</FieldLabel>
          <Textarea id="a-goal" value={goal} onChange={(e) => setGoal(e.target.value)} aria-invalid={tried && !goal.trim() || undefined} className="max-h-96 min-h-32" placeholder={tr("例如：汇总昨天新开的 issue，按模块分组发给我。")} />
          {tried && !goal.trim() ? <FieldError>{tr("请描述需要完成的工作")}</FieldError> : <FieldDescription>{tr("每次触发时 Stevin 按这段说明去做，结果发给你。")}</FieldDescription>}
        </Field>
        <Section title={tr("触发条件")} hint={triggers.length > 1 ? tr("满足任意一个就运行") : undefined} action={
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button size="sm" variant="outline"><Plus data-icon="inline-start" />{tr("添加触发")}</Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setTriggers((t) => [...t, blankSchedule(zone)])}><CalendarClock />{tr("按时间")}</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setTriggers((t) => [...t, { key: draftKey++, type: "github", repo: "", event: "issues", action: "" }])}><GitBranch />GitHub</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setTriggers((t) => [...t, { key: draftKey++, type: "feishu_base", base: "", table: "", watched_field: "", extra: {} }])}><Table2 />{tr("多维表格")}</DropdownMenuItem>
                {!hasCustom && <DropdownMenuItem onSelect={() => setTriggers((t) => [...t, { key: draftKey++, type: "custom" }])}><Webhook />Webhook</DropdownMenuItem>}
              </DropdownMenuContent>
            </DropdownMenu>
          }>
          {triggers.map((t) => <TriggerEditor key={t.key} t={t} filter={filter} onFilter={setFilter} onChange={(patch) => set(t.key, patch)} onRemove={() => setTriggers((all) => all.filter((x) => x.key !== t.key))} />)}
          {!triggers.length && <Panel className="py-6 text-center text-muted-foreground">{tr("还没有触发条件。")}</Panel>}
        </Section>
      </DetailGrid>
    </div>
  )
}

function TriggerEditor({ t, filter, onFilter, onChange, onRemove }: { t: Draft; filter: string; onFilter: (value: string) => void; onChange: (patch: Partial<Draft>) => void; onRemove: () => void }) {
  const Icon = KIND_ICON[t.type] ?? Zap
  const visualSchedule = t.type === "schedule" && !t.editingRule ? t.schedule : null
  const repos = useQuery({ queryKey: ["automations", "github-repos"], queryFn: () => api<{ repos: string[] | { full_name: string }[]; error?: string }>("/api/automations/github-repos"), enabled: t.type === "github", staleTime: 300_000 })
  const repoNames = (repos.data?.repos ?? []).map((r) => typeof r === "string" ? r : r.full_name)
  const repoOptions = [...new Set([...repoNames, t.type === "github" ? t.repo : ""].filter(Boolean))].map((name) => ({ value: name, label: name }))
  return (
    <Panel className="flex flex-col gap-3 pt-2 pb-4">
      <div className="flex min-h-8 items-center gap-2 text-sm font-medium"><Icon className="size-4 text-muted-foreground" />{KIND_LABEL[t.type]}
        <Button variant="ghost" size="icon-sm" className="ml-auto text-muted-foreground" aria-label={tr("移除这个触发")} onClick={onRemove}><X /></Button>
      </div>
      {t.type === "schedule" && (visualSchedule ? <ScheduleFields s={visualSchedule} tz={t.tz} onChange={(schedule) => onChange({ schedule })} onZone={(tz) => onChange({ tz })} onRaw={() => {
        const rrule = scheduleDraftRule(t, new Date())
        // Keep the visual draft until the generated rule is actually edited.
        if (rrule) onChange({ editingRule: true, rrule })
        else toast.error(tr("找不到下一次运行时间"))
      }} />
        : <Field>
          <FieldLabel htmlFor={`schedule-rule-${t.key}`}>{tr("自定义重复规则")}</FieldLabel>
          <Textarea id={`schedule-rule-${t.key}`} value={t.rrule} onChange={(e) => onChange({ schedule: null, rrule: e.target.value })}
            aria-describedby={`schedule-example-${t.key}`} spellCheck={false} className="min-h-20 font-mono text-xs md:text-xs" />
          <div id={`schedule-example-${t.key}`} className="grid gap-1.5">
            <FieldDescription className="text-xs">{tr("示例：每天上午 9:00（{0}）运行。", [t.tz])}</FieldDescription>
            <pre className="rounded-md bg-muted px-3 py-2 font-mono text-xs whitespace-pre-wrap wrap-anywhere text-muted-foreground">{buildRule({ freq: "daily", every: 1, days: [1], date: 1, time: "09:00", day: "", end: { kind: "never" }, start: "19700101T000000" }, t.tz)}</pre>
          </div>
          <RuleCheck rrule={t.rrule} />
          <VisualBack rrule={t.rrule} draft={t.schedule} onBack={(schedule, tz) => onChange({ editingRule: false, schedule, tz })} />
        </Field>)}
      {t.type === "github" && <FieldGroup className="grid gap-3 sm:grid-cols-3">
        <Field className="sm:col-span-2">
          <FieldLabel htmlFor={`g-repo-${t.key}`}>{tr("仓库")}</FieldLabel>
          <MenuSelect id={`g-repo-${t.key}`} value={t.repo} onValueChange={(repo) => onChange({ repo })} label={tr("仓库")} placeholder={tr("选择仓库")} searchable className="w-full" options={repoOptions}
            create={(query) => /^[^/\s]+\/[^/\s]+$/.test(query) ? tr("使用「{0}」", [query]) : null} />
          {repos.data?.error && <FieldDescription className="text-xs">{repos.data.error}</FieldDescription>}
        </Field>
        <Field>
          <FieldLabel>{tr("事件")}</FieldLabel>
          <MenuSelect value={t.event} onValueChange={(event) => onChange({ event })} label={tr("事件")} searchable className="w-full" options={githubEventOptions(t.event)} create={(query) => /^[a-z_]+$/.test(query) ? tr("使用「{0}」", [query]) : null} />
          <FieldDescription className="text-xs">{tr("能否收到取决于仓库权限。")}</FieldDescription>
        </Field>
        <Field className="sm:col-span-3">
          <FieldLabel htmlFor={`g-act-${t.key}`}>{tr("动作")}<span className="font-normal text-muted-foreground">{tr("（选填）")}</span></FieldLabel>
          <Input id={`g-act-${t.key}`} value={t.action} onChange={(e) => onChange({ action: e.target.value })} placeholder="opened" />
        </Field>
      </FieldGroup>}
      {t.type === "feishu_base" && <FieldGroup className="gap-3">
        <Field><FieldLabel htmlFor={`b-base-${t.key}`}>{tr("多维表格链接")}</FieldLabel><Input id={`b-base-${t.key}`} value={t.base} onChange={(e) => onChange({ base: e.target.value })} placeholder="https://….feishu.cn/base/…" /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field><FieldLabel htmlFor={`b-table-${t.key}`}>{tr("数据表")}</FieldLabel><Input id={`b-table-${t.key}`} value={t.table} onChange={(e) => onChange({ table: e.target.value })} /></Field>
          <Field><FieldLabel htmlFor={`b-field-${t.key}`}>{tr("盯住的字段")}</FieldLabel><Input id={`b-field-${t.key}`} value={t.watched_field} onChange={(e) => onChange({ watched_field: e.target.value })} /></Field>
        </div>
        <FieldDescription className="text-xs">{tr("这个字段有了值就运行一次。")}</FieldDescription>
      </FieldGroup>}
      {t.type === "custom" && <FieldGroup className="gap-3">
        <Field>
          <FieldLabel htmlFor="a-filter">{tr("过滤")}</FieldLabel>
          <Input id="a-filter" value={filter} onChange={(e) => onFilter(e.target.value)} className="font-mono text-sm" placeholder={'"status":\\s*"failed"'} />
          <FieldDescription className="text-xs">{tr("只处理请求体匹配这个正则的事件；留空则全部处理。")}</FieldDescription>
        </Field>
        <FieldDescription className="text-xs">{tr("创建后会有自己的地址和密钥，显示在自动化页面上。")}</FieldDescription>
      </FieldGroup>}
    </Panel>
  )
}

const FREQS: { value: RuleFreq; label: string }[] = [{ value: "once", label: tr("仅一次") }, { value: "hourly", label: tr("每小时") }, { value: "daily", label: tr("每天|频率") }, { value: "weekdays", label: tr("工作日") }, { value: "weekly", label: tr("每周|频率") }, { value: "monthly", label: tr("每月|频率") }]
const two = (n: number) => String(n).padStart(2, "0")
const HOURS = Array.from({ length: 24 }, (_, i) => two(i))
const MINUTES = Array.from({ length: 60 }, (_, i) => two(i))
const DATES = Array.from({ length: 31 }, (_, i) => String(i + 1))
const INTERVAL_FREQS: RuleFreq[] = ["hourly", "daily", "weekly", "monthly"]
const INTERVAL_UNITS: Partial<Record<RuleFreq, string>> = { hourly: "小时|计划间隔", daily: "天|计划间隔", weekly: "周|计划间隔", monthly: "个月|计划间隔" }
const END_OPTIONS = [{ value: "never", label: tr("不结束") }, { value: "count", label: tr("运行 N 次后") }, { value: "until", label: tr("到某天为止") }]
const nextMonth = (day: string) => {
  const [year, month, date] = day.split("-").map(Number)
  const nextYear = year + Math.floor(month / 12)
  const nextMonth = month % 12 + 1
  const last = new Date(Date.UTC(nextYear, nextMonth, 0)).getUTCDate()
  return `${nextYear}-${two(nextMonth)}-${two(Math.min(date, last))}`
}

function localDate(value: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return undefined
  const [year, month, day] = match.slice(1).map(Number)
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : undefined
}
const localDateValue = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
function DateField({ value, today, label, onChange }: { value: string; today: string; label: string; onChange: (value: string) => void }) {
  const [open, setOpen] = React.useState(false)
  const selected = localDate(value)
  const before = localDate(today)
  const formatted = selected ? new Intl.DateTimeFormat(lang === "zh" ? "zh-CN" : "en-US", { year: "numeric", month: "short", day: "numeric" }).format(selected) : label
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild><Button variant="secondary" aria-label={label} className="w-full justify-between font-normal text-foreground">
      <span className={cn("truncate", !selected && "text-muted-foreground")}>{formatted}</span><CalendarIcon className="size-4 shrink-0 text-muted-foreground" />
    </Button></PopoverTrigger>
    <PopoverContent align="start" className="w-auto p-0">
      <Calendar mode="single" selected={selected} defaultMonth={selected} disabled={{ before: before! }} onSelect={(date) => { if (date) { onChange(localDateValue(date)); setOpen(false) } }} autoFocus locale={lang === "zh" ? zhCN : undefined} />
    </PopoverContent>
  </Popover>
}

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
function VisualBack({ rrule, draft, onBack }: { rrule: string; draft: RulePlan | null; onBack: (s: RulePlan, tz: string) => void }) {
  const parsed = draft ?? parseRule(rrule)
  return (
    <div className="flex flex-wrap items-center gap-x-3">
      <Button type="button" variant="ghost" size="sm" className={MODE_BUTTON} disabled={!parsed} onClick={() => parsed && onBack(parsed, zoneOf(rrule) ?? localZone())}>{tr("切回可视化")}</Button>
      {!parsed && <FieldDescription className="text-xs">{tr("这条规则太复杂，只能用 RRULE 编辑。")}</FieldDescription>}
    </div>
  )
}

function ScheduleFields({ s, tz, onChange, onZone, onRaw }: { s: RulePlan; tz: string; onChange: (s: RulePlan) => void; onZone: (tz: string) => void; onRaw: () => void }) {
  return (
    <FieldGroup className="gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <Field className="w-32"><FieldLabel>{tr("频率")}</FieldLabel><MenuSelect value={s.freq} onValueChange={(v) => { const freq = v as RuleFreq; onChange({ ...s, freq, ...(freq === "once" && !s.day ? { day: todayIn(tz) } : {}) }) }} label={tr("频率")} className="w-full" options={FREQS} /></Field>
        {INTERVAL_FREQS.includes(s.freq) && <Field className="w-auto"><FieldLabel>{tr("间隔")}</FieldLabel><div className="flex items-center gap-1.5"><Input type="number" min={1} max={99} inputMode="numeric" aria-label={tr("间隔")} value={Number.isNaN(s.every) ? "" : String(s.every)} onChange={(e) => onChange({ ...s, every: e.target.value === "" ? Number.NaN : Number(e.target.value) })} className="w-16 text-center tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" /><span className="whitespace-nowrap text-xs text-muted-foreground">{tr(INTERVAL_UNITS[s.freq]!, [s.every])}</span></div></Field>}
        {s.freq === "once" && <Field className="w-44"><FieldLabel>{tr("日期")}</FieldLabel><DateField value={s.day} today={todayIn(tz)} label={tr("日期")} onChange={(day) => onChange({ ...s, day })} /></Field>}
        {s.freq === "monthly" && <Field className="w-24"><FieldLabel>{tr("日期")}</FieldLabel><NumberSelect value={String(s.date)} values={DATES} label={tr("日期")} onChange={(v) => onChange({ ...s, date: Number(v) })} format={(v) => tr("{0} 日", [v])} /></Field>}
        {s.freq === "hourly" ? <Field className="w-auto"><FieldLabel>{tr("分钟|每小时分钟")}</FieldLabel><NumberSelect value={s.time.slice(3, 5)} values={MINUTES} label={tr("分钟|每小时分钟")} onChange={(m) => onChange({ ...s, time: `${s.time.slice(0, 2)}:${m}` })} format={(v) => tr("第 {0} 分", [v])} /></Field>
          : <Field className="w-auto"><FieldLabel>{tr("时间")}</FieldLabel><div className="flex items-center gap-1.5"><NumberSelect value={s.time.slice(0, 2)} values={HOURS} label={tr("小时")} onChange={(h) => onChange({ ...s, time: `${h}:${s.time.slice(3, 5)}` })} /><span className="text-muted-foreground">:</span><NumberSelect value={s.time.slice(3, 5)} values={MINUTES} label={tr("分钟")} onChange={(m) => onChange({ ...s, time: `${s.time.slice(0, 2)}:${m}` })} /></div></Field>}
        {/* Each schedule keeps its own zone: written into the rule as TZID, which core schedules by. */}
        <Field className="w-auto min-w-48"><FieldLabel>{tr("时区")}</FieldLabel><MenuSelect value={tz} onValueChange={onZone} label={tr("时区")} className="w-full" options={zoneChoices(tz)} /></Field>
      </div>
      {s.freq === "weekly" && <Field><FieldLabel>{tr("星期")}</FieldLabel><div className="flex flex-wrap gap-1.5" role="group" aria-label={tr("星期")}>
        {DAY_LABEL.map((d, i) => { const on = s.days.includes(i + 1); return <Button key={d} type="button" size="sm" variant={on ? "default" : "outline"} aria-pressed={on} className="w-9" onClick={() => onChange({ ...s, days: on ? s.days.filter((x) => x !== i + 1) : [...s.days, i + 1] })}>{d}</Button> })}
      </div></Field>}
      {s.freq !== "once" && <div className="flex flex-wrap items-end gap-3">
        <Field className="w-36"><FieldLabel>{tr("结束|计划结束方式")}</FieldLabel><MenuSelect value={s.end.kind} onValueChange={(v) => onChange(v === "count" ? { ...s, end: { kind: "count", count: 10 }, start: "" } : v === "until" ? { ...s, end: { kind: "until", date: nextMonth(todayIn(tz)) }, start: "19700101T000000" } : { ...s, end: { kind: "never" }, ...(s.end.kind === "count" ? { start: "19700101T000000" } : {}) })} label={tr("结束|计划结束方式")} className="w-full" options={END_OPTIONS} /></Field>
        {s.end.kind === "count" && <Field className="w-auto"><FieldLabel>{tr("运行次数")}</FieldLabel><div className="flex items-center gap-1.5"><Input type="number" min={1} max={999} inputMode="numeric" aria-label={tr("运行次数")} value={Number.isNaN(s.end.count) ? "" : String(s.end.count)} onChange={(e) => onChange({ ...s, end: { kind: "count", count: e.target.value === "" ? Number.NaN : Number(e.target.value) } })} className="w-20 text-center tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" /><span className="text-xs text-muted-foreground">{tr("次|运行次数", [s.end.count])}</span></div></Field>}
        {s.end.kind === "until" && <Field className="w-44"><FieldLabel>{tr("结束日期")}</FieldLabel><DateField value={s.end.date} today={todayIn(tz)} label={tr("结束日期")} onChange={(date) => onChange({ ...s, end: { kind: "until", date } })} /></Field>}
      </div>}
      <Button type="button" variant="ghost" size="sm" className={MODE_BUTTON} onClick={onRaw}>{tr("用 RRULE 编辑")}</Button>
    </FieldGroup>
  )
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
