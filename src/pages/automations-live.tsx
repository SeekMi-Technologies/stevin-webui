// The automations page on core's data (console/routers/automations.py). The list is
// GET /api/automations; an automation's page reads GET /api/automations/{id} and its events
// (/events: the window's counts, then the recent runs and refusals). Create and edit share one
// form whose fields are the agent tool's own (title, instructions, triggers, model, MCP scope,
// webhook filter, max runs per hour). Run now, retry a run, rotate the webhook key and cancel are
// buttons on the page. Core has no pause: an automation runs until it is cancelled.
import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowUpRight, CalendarClock, CircleAlert, Copy, Eye, GitBranch, KeyRound, Pencil, Play, Plus, RotateCw, Server, Table2, Trash2, Webhook, X, Zap } from "lucide-react"
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"
import { toast } from "sonner"

import { DetailGrid, DetailHead, EditActions, HeadMore, openDetail, PageBlock, Prop, SidePanel } from "@/components/detail"
import { useDraftGuard } from "@/components/draft-guard"
import { Markdown } from "@/components/markdown"
import { MenuSelect } from "@/components/menu-select"
import { byName, FillerRows, ListIcons, ListSearch, ListSort, ListTable, ListToolbar, LogoTile, NameCell, NoMatch, OpenableTableRow, PageEmpty, RowMenu, TablePager, useListTools, usePaged } from "@/components/page-table"
import { StatusBadge } from "@/components/status"
import { TopBar } from "@/components/top-bar"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { DAY_LABEL, scheduleText, type Freq, type Schedule } from "@/data"
import { lang, tr } from "@/i18n"
import { api, ApiError } from "@/lib/api"
import { buildRule, localZone, parseRule, zoneOf, type AutomationDetail, type CoreAutomation, type CoreTrigger, type Events, type McpOption, type ModelAccess } from "@/lib/automations"
import { navigate } from "@/lib/router"
import { cn } from "@/lib/utils"
import { stamp } from "@/lib/tasks"
import { useSession } from "@/session"

const errorText = (e: unknown) => e instanceof ApiError && typeof e.detail === "string" ? e.detail : tr("请求失败，请重试")
const path = (id: string) => `/api/automations/${encodeURIComponent(id)}`
const when = (iso: string | null | undefined) => stamp(iso || null)?.toLocaleString(lang === "en" ? "en-US" : "zh-CN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }) ?? "—"
const KIND_ICON: Record<string, typeof Zap> = { schedule: CalendarClock, github: GitBranch, custom: Webhook, feishu_base: Table2 }
const KIND_LABEL: Record<string, string> = { schedule: tr("按时间"), github: "GitHub", custom: "Webhook", feishu_base: tr("多维表格") }
const kindOf = (a: { triggers: CoreTrigger[] }) => a.triggers[0]?.type ?? "custom"
// The list's one line: the kind in the reader's words, then what sets it off. A rule that names no
// hour fires at midnight; a GitHub trigger is its repository and event, the owner left out.
const triggerBrief = (t: CoreTrigger, described?: string) => {
  const label = KIND_LABEL[t.type] ?? t.type
  if (t.type === "schedule") {
    const rule = String((t as { rrule: string }).rrule)
    const s = parseRule(rule) ?? (/BYHOUR|BYMINUTE/.test(rule) ? null : parseRule(`${rule.trim()};BYHOUR=0;BYMINUTE=0`))
    return `${label} · ${s ? scheduleText(s) : rule.split("RRULE:").pop()!.trim()}`
  }
  if (t.type === "github") { const g = t as { repo?: string; event?: string }; if (g.repo) return [label, g.repo.split("/").pop(), g.event].filter(Boolean).join(" · ") }
  const rest = (described ?? "").split(" · ").slice(1).join(" · ")
  return rest ? `${label} · ${rest}` : label
}
const count = (d: Record<string, string | number>, k: string) => Number(d[k]) || 0
// One bar a day, coloured by the worst thing that happened on it.
function RunStrip({ days }: { days?: Record<string, string | number>[] }) {
  const total = (days ?? []).reduce((n, d) => n + count(d, "succeeded") + count(d, "failed") + count(d, "skipped") + count(d, "rejected"), 0)
  const failures = (days ?? []).reduce((n, d) => n + count(d, "failed"), 0)
  if (!days?.length || !total) return <span className="text-xs text-muted-foreground">—</span>
  return (
    <div role="img" aria-label={tr("近 30 天 {0} 次，{1} 次失败", [total, failures])} className="flex w-32 items-center gap-px">
      {days.map((d) => <span key={String(d.day)} aria-hidden="true" className={cn("h-4 min-w-[3px] flex-1 rounded-[1px]", count(d, "failed") ? "bg-destructive" : count(d, "skipped") + count(d, "rejected") ? "bg-chart-3" : count(d, "succeeded") ? "bg-chart-2" : "bg-muted-foreground/15")} />)}
    </div>
  )
}
const eventDriven = (a: { triggers: CoreTrigger[] }) => a.triggers.some((t) => t.type !== "schedule")
// core stores the cap as {"max_runs": n, "window_minutes": 60}; "{}" is uncapped.
const maxRuns = (raw?: string) => { try { return (JSON.parse(raw || "{}") as { max_runs?: number }).max_runs || undefined } catch { return undefined } }

export function LiveAutomationsPage({ sub }: { sub?: string }) {
  if (sub === "new") return <AutomationForm />
  if (sub?.endsWith("/edit")) return <EditAutomation id={sub.slice(0, -5)} />
  if (sub) return <LiveAutomation key={sub} id={sub} />
  return <LiveAutomationList />
}

function LiveAutomationList() {
  const { can } = useSession()
  const list = useQuery({ queryKey: ["automations", "list"], queryFn: () => api<{ automations: CoreAutomation[] } & ModelAccess>("/api/automations"), refetchInterval: 15_000 })
  const items = list.data?.automations ?? []
  const [kind, setKind] = React.useState("all")
  // An automation with both a schedule and an event trigger belongs under both tabs.
  const hasSchedule = (a: CoreAutomation) => a.triggers.some((t) => t.type === "schedule")
  const rows = items.filter((a) => kind === "all" || (kind === "schedule" ? hasSchedule(a) : eventDriven(a)))
  const tools = useListTools(rows, (a) => `${a.title} ${a.goal}`, byName((a: CoreAutomation) => a.title))
  const paged = usePaged(tools.rows, `${kind}|${tools.key}`)
  const write = can("tasks:write")
  const [running, setRunning] = React.useState<CoreAutomation | null>(null)
  const [cancelling, setCancelling] = React.useState<CoreAutomation | null>(null)
  React.useEffect(() => {
    const on = () => navigate("automations/new")
    window.addEventListener("hl:new-automation", on)
    return () => window.removeEventListener("hl:new-automation", on)
  }, [])
  if (list.error && !list.data) return (
    <Alert variant="destructive">
      <CircleAlert />
      <AlertTitle>{tr("自动化加载失败")}</AlertTitle>
      <AlertDescription>{errorText(list.error)}</AlertDescription>
      <Button variant="outline" size="sm" className="col-start-2 mt-2 w-fit" onClick={() => void list.refetch()}><RotateCw data-icon="inline-start" />{tr("重试")}</Button>
    </Alert>
  )
  return (
    <div className="flex flex-col gap-4">
      <ListToolbar value={kind} onValueChange={setKind} tabs={[
        { value: "all", label: tr("全部"), count: items.length },
        { value: "schedule", label: tr("按时间"), count: items.filter(hasSchedule).length },
        { value: "event", label: tr("按事件"), count: items.filter(eventDriven).length },
      ]}>
        <ListIcons>
          <ListSearch value={tools.q} onChange={tools.setQ} label={tr("搜索自动化")} />
          <ListSort value={tools.sort} onValueChange={tools.setSort} options={byName((a: CoreAutomation) => a.title)} />
        </ListIcons>
        {write && <Button onClick={() => navigate("automations/new")}><Plus data-icon="inline-start" />{tr("新建自动化")}</Button>}
      </ListToolbar>
      {!list.data ? <div aria-busy="true" className="h-64" /> : items.length === 0 ? (
        <PageEmpty icon={<Zap />} title={tr("还没有自动化")} description={tr("让 Stevin 按时间或事件自动做事：在这里新建，或在聊天里告诉它。")}>
          {write && <Button variant="secondary" onClick={() => navigate("automations/new")}><Plus data-icon="inline-start" />{tr("新建自动化")}</Button>}
        </PageEmpty>
      ) : tools.rows.length ? (
        <ListTable>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{tr("名称")}</TableHead>
              <TableHead className="hidden w-36 md:table-cell">{tr("近 30 天")}</TableHead>
              <TableHead className="w-36">{tr("上次触发")}</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {paged.rows.map((a) => {
              const Icon = KIND_ICON[kindOf(a)] ?? Zap
              return (
                <OpenableTableRow key={a.id} onOpen={() => openDetail("automations", a.id)}>
                  <TableCell className="max-w-0"><NameCell media={<LogoTile><Icon /></LogoTile>} title={a.title} sub={a.triggers.length ? `${triggerBrief(a.triggers[0], a.describe[0])}${a.triggers.length > 1 ? tr(" 等 {0} 个触发条件", [a.triggers.length]) : ""}` : undefined} /></TableCell>
                  <TableCell className="hidden md:table-cell"><RunStrip days={a.spark} /></TableCell>
                  <TableCell>{a.stalled ? <StatusBadge tone="warn">{tr("已停止触发")}</StatusBadge> : a.missed_at ? <StatusBadge tone="warn">{tr("错过 {0}", [when(a.missed_at)])}</StatusBadge> : <span className="text-muted-foreground tabular-nums">{a.last_run_at ? when(a.last_run_at) : tr("还没运行过")}</span>}</TableCell>
                  <TableCell>
                    <RowMenu items={[
                      { label: tr("查看详情"), icon: Eye, onSelect: () => openDetail("automations", a.id) },
                      ...(write ? [
                        { label: tr("立即运行"), icon: Play, onSelect: () => setRunning(a) },
                        { label: tr("编辑"), icon: Pencil, onSelect: () => navigate(`automations/${a.id}/edit`) },
                        "separator" as const,
                        { label: tr("删除"), icon: Trash2, destructive: true, onSelect: () => setCancelling(a) },
                      ] : []),
                    ]} />
                  </TableCell>
                </OpenableTableRow>
              )
            })}
            <FillerRows paged={paged} cols={4} />
          </TableBody>
        </ListTable>
      ) : <NoMatch onClear={tools.searching ? () => tools.setQ("") : undefined} />}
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
    onSuccess: () => { toast(tr("已开始运行"), { description: a!.title }); setContext(""); onOpenChange(false) },
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["automations"] }),
  })
  return (
    <Dialog open={!!a} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{tr("立即运行 {0}", [a?.title])}</DialogTitle>
          <DialogDescription>{a && eventDriven(a) ? tr("这次运行没有真正的事件。可以写下它本该带来的内容（比如哪个 issue、改了什么），Stevin 会据此处理；留空也行。") : tr("按平时的方式运行一次，结果照常发送。")}</DialogDescription>
        </DialogHeader>
        {a && eventDriven(a) && <Textarea value={context} onChange={(e) => setContext(e.target.value)} maxLength={4000} placeholder={tr("例如：acme/web 的 issue #42 刚被打上 bug 标签")} aria-label={tr("这次运行的内容")} className="min-h-24" />}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{tr("取消")}</Button>
          <Button disabled={run.isPending} onClick={() => run.mutate()}><Play data-icon="inline-start" />{tr("运行")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function CancelDialog({ a, onOpenChange, onDone }: { a: { id: string; title: string } | null; onOpenChange: (o: boolean) => void; onDone?: () => void }) {
  const queries = useQueryClient()
  const cancel = useMutation({
    mutationFn: () => api(`${path(a!.id)}/cancel`, { method: "POST" }),
    onSuccess: () => { toast(tr("已删除 {0}", [a!.title])); onOpenChange(false); onDone?.() },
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
const plain = (md: string) => md.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/(\*\*|__|`)/g, "").replace(/\s+/g, " ").trim()

function LiveAutomation({ id }: { id: string }) {
  const queries = useQueryClient()
  const detail = useQuery({ queryKey: ["automations", "one", id], queryFn: () => api<AutomationDetail>(path(id)) })
  const events = useQuery({ queryKey: ["automations", "events", id], queryFn: () => api<Events>(`${path(id)}/events`), refetchInterval: 10_000 })
  const [running, setRunning] = React.useState(false)
  const [cancelling, setCancelling] = React.useState(false)
  const [rotating, setRotating] = React.useState(false)
  const [showKey, setShowKey] = React.useState(false)
  const [showGoal, setShowGoal] = React.useState(false)
  const paged = usePaged(events.data?.rows ?? [])
  const act = useMutation({
    mutationFn: ({ verb }: { verb: string; done?: string }) => api<{ secret?: string }>(`${path(id)}/${verb}`, { method: "POST" }),
    onSuccess: (r, { done }) => { if (done) toast(done); if (r?.secret) setShowKey(true) },
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["automations"] }),
  })
  const a = detail.data
  if (detail.error && !a) return (
    <Alert variant="destructive">
      <CircleAlert />
      <AlertTitle>{detail.error instanceof ApiError && detail.error.status === 404 ? tr("没有这个自动化") : tr("自动化加载失败")}</AlertTitle>
      <AlertDescription>{errorText(detail.error)}</AlertDescription>
    </Alert>
  )
  if (!a) return <div role="status" aria-busy="true" aria-label={tr("加载中")} className="flex flex-col gap-8"><div className="flex items-center gap-4"><Skeleton className="size-12 rounded-xl" /><div className="flex flex-col gap-2"><Skeleton className="h-5 w-64" /><Skeleton className="h-3 w-40" /></div></div><Skeleton className="h-28 w-full rounded-xl" /><Skeleton className="h-52 w-full rounded-xl" /></div>
  const Icon = KIND_ICON[kindOf(a)] ?? Zap
  const copy = async (text: string) => { try { await navigator.clipboard.writeText(text); toast(tr("已复制")) } catch { toast.error(tr("复制失败，请重试")) } }
  const rows = paged.rows
  const limit = maxRuns(a.rate_limit)
  const stats = events.data?.stats
  const days = (events.data?.daily ?? []).map((d) => ({ date: String(d.day).slice(5).replace("-", "/"), ok: count(d, "succeeded"), failed: count(d, "failed"), skipped: count(d, "skipped") + count(d, "rejected") }))
  const longGoal = a.goal.length > 200 || a.goal.split("\n").length > 4
  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media={<Icon />}
        title={a.title}
        meta={<>{a.stalled ? <StatusBadge tone="warn">{tr("已停止触发")}</StatusBadge> : <StatusBadge tone="ok">{tr("运行中")}</StatusBadge>}<span>{a.last_run_at ? tr("上次运行 {0}", [when(a.last_run_at)]) : tr("还没运行过")}</span></>}
        actions={a.can_write ? <>
          <Button variant="outline" onClick={() => setRunning(true)}><Play data-icon="inline-start" />{tr("立即运行")}</Button>
          <Button variant="outline" onClick={() => navigate(`automations/${a.id}/edit`)}><Pencil data-icon="inline-start" />{tr("编辑")}</Button>
          <HeadMore>
            {a.address && a.triggers.some((t) => t.type === "custom") && <DropdownMenuItem onSelect={() => setRotating(true)}><KeyRound />{tr("更换密钥")}</DropdownMenuItem>}
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => setCancelling(true)}><Trash2 />{tr("删除")}</DropdownMenuItem>
          </HeadMore>
        </> : undefined}
      />
      {a.missed_at && <Alert><CircleAlert /><AlertTitle>{tr("错过了一次运行")}</AlertTitle><AlertDescription>{tr("{0} 本该运行，但当时服务没有在线。错过的不会补跑；需要的话可以立即运行一次。", [when(a.missed_at)])}</AlertDescription></Alert>}
      {a.stalled && <Alert><CircleAlert /><AlertTitle>{tr("已停止触发")}</AlertTitle><AlertDescription>{tr("它的触发源已经不再送达事件。检查一下集成或 Webhook 的配置。")}</AlertDescription></Alert>}
      <DetailGrid aside={
        <SidePanel>
          <Prop label={tr("触发条件")}>
            {a.triggers.map((t, i) => { const I = KIND_ICON[t.type] ?? Zap; return <span key={i} className="flex items-start gap-2"><I className="mt-0.5 size-4 shrink-0 text-muted-foreground" /><span className="min-w-0 [overflow-wrap:anywhere]">{triggerBrief(t, a.describe[i])}</span></span> })}
            {a.triggers.length > 1 && <span className="text-xs text-muted-foreground">{tr("满足任意一个就运行")}</span>}
          </Prop>
          <Prop label={tr("上次触发")}><span>{a.last_run_at ? when(a.last_run_at) : tr("还没运行过")}</span></Prop>
          {a.triggers.some((t) => t.type === "schedule") && <Prop label={tr("时区")}><span>{a.triggers.map((t) => t.type === "schedule" ? zoneOf(String((t as { rrule: string }).rrule)) : null).filter(Boolean).join("、")}</span></Prop>}
          <Prop label={tr("模型")}><span>{a.model_display_name}{a.model_uses_default && <span className="text-muted-foreground"> · {tr("跟随默认")}</span>}{!a.model_available && <span className="text-destructive"> · {tr("不可用")}</span>}</span></Prop>
          <Prop label={tr("可用的 MCP")}>
            {a.mcp_scope === null ? <span className="text-muted-foreground">{tr("所有已接入的")}</span>
              : a.mcp_scope.length === 0 ? <span className="text-muted-foreground">{tr("不使用 MCP")}</span>
              : <div className="flex flex-wrap gap-1.5">{a.mcp_scope_resources.map((r) => <Badge key={r.resource_id} variant="outline" className="bg-background font-normal">{r.logo ? <img src={r.logo} alt="" className="size-3.5" /> : <Server />}{r.title}</Badge>)}</div>}
          </Prop>
          {limit ? <Prop label={tr("频率上限")}><span>{tr("每小时最多 {0} 次", [limit])}</span></Prop> : null}
          <Prop label={tr("创建于")}><span>{when(a.created)}</span></Prop>
        </SidePanel>
      }>
        <Card className="gap-0 overflow-hidden py-0">
          <div className="flex h-11 items-center pr-2 pl-5 text-sm"><span className="font-medium">{tr("要做什么")}</span>
            {longGoal && <Button variant="ghost" size="sm" className="ml-auto text-muted-foreground" onClick={() => setShowGoal((v) => !v)}>{showGoal ? tr("收起") : tr("展开全部")}</Button>}
          </div>
          <div className="relative border-t">
            <Markdown text={a.goal} breaks className={longGoal && !showGoal ? "max-h-28 overflow-hidden px-5 py-4" : "px-5 py-4"} />
            {longGoal && !showGoal && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-card to-transparent" />}
          </div>
        </Card>
        {(a.address || a.address_error) && (
          <PageBlock title={tr("Webhook 地址")} description={tr("把事件 POST 到这个地址，请求头带上密钥。")}>
            <Card><CardContent className="flex flex-col gap-3">
              {a.address_error ? <p className="text-sm text-destructive">{a.address_error}</p> : <>
                <div className="flex items-center gap-2"><Input readOnly value={a.address} className="font-mono text-xs" aria-label={tr("Webhook 地址")} onFocus={(e) => e.currentTarget.select()} /><Button size="sm" variant="outline" onClick={() => void copy(a.address!)}><Copy data-icon="inline-start" />{tr("复制")}</Button></div>
                {a.secret !== undefined && <div className="flex items-center gap-2">
                  <Input readOnly type={showKey ? "text" : "password"} value={a.secret} className="font-mono text-xs" aria-label={tr("密钥")} />
                  <Button size="sm" variant="ghost" onClick={() => setShowKey((v) => !v)}>{showKey ? tr("隐藏") : tr("显示")}</Button>
                  <Button size="sm" variant="outline" onClick={() => void copy(a.secret!)}><Copy data-icon="inline-start" />{tr("复制")}</Button>
                </div>}
                {a.webhook_filter && <p className="text-xs text-muted-foreground">{tr("只处理匹配这个正则的请求：")}<code className="font-mono">{a.webhook_filter}</code></p>}
              </>}
            </CardContent></Card>
          </PageBlock>
        )}
        <Card className="gap-0 overflow-hidden py-0">
          <div className="flex h-11 items-center justify-between gap-3 px-5 text-sm">
            <span className="font-medium">{tr("运行情况")}</span>
            <span className="text-xs text-muted-foreground tabular-nums">{!events.data ? tr("加载中") : [tr("近 {0} 天", [events.data.window_days]), stats?.fires ? stats.success_rate !== null ? tr("{0} 次 · 成功率 {1}%", [stats.fires, stats.success_rate]) : tr("{0} 次", [stats.fires]) : tr("还没运行过")].join(" · ")}</span>
          </div>
          <CardContent className="border-t px-5 py-4">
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
          </CardContent>
        </Card>
        <Card className="gap-0 overflow-hidden py-0">
          <div className="flex h-11 items-center justify-between gap-3 px-5 text-sm">
            <span className="font-medium">{tr("运行记录")}</span>
            <span className="text-xs text-muted-foreground tabular-nums">{!events.data ? tr("加载中") : paged.total ? tr("最近 {0} 条", [paged.total]) : tr("尚无运行记录")}</span>
          </div>
          <CardContent className="px-0">
            {events.error && !events.data ? <p className="border-t px-5 py-4 text-sm text-destructive">{errorText(events.error)}</p>
              : !events.data ? <div role="status" aria-busy="true" aria-label={tr("加载中")} className="flex flex-col gap-3 border-t px-5 py-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-5 w-full" />)}</div>
              : paged.total === 0 ? <p className="border-t px-5 py-4 text-sm text-muted-foreground">{a.can_write ? tr("到了触发时间会自动运行；想先看看效果，点「立即运行」。") : tr("还没运行过。")}</p> : (
              <Table className="table-fixed [&_td]:py-3 [&_td]:text-foreground [&_th]:h-9 [&_tr>*:first-child]:pl-5 [&_tr>*:last-child]:pr-5 [&_thead_tr]:border-t">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-24">{tr("结果")}</TableHead>
                    <TableHead>{tr("摘要")}</TableHead>
                    <TableHead className="w-32">{tr("时间")}</TableHead>
                    <TableHead className="w-8 sm:w-24"><span className="sr-only">{tr("对话")}</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r, i) => {
                    const o = OUTCOME[r.outcome] ?? { tone: "idle" as const, label: r.outcome }
                    const what = plain(r.what)
                    return (
                      <TableRow key={`${r.at}-${paged.start + i}`}>
                        <TableCell><StatusBadge tone={o.tone}>{o.label}{r.n > 1 ? ` ×${r.n}` : ""}</StatusBadge></TableCell>
                        <TableCell className="max-w-0 truncate text-muted-foreground!" title={what}>{what || "—"}</TableCell>
                        <TableCell className="truncate text-muted-foreground! tabular-nums" title={r.seconds !== null ? tr("用时 {0}", [`${r.seconds}s`]) : undefined}>{when(r.at)}</TableCell>
                        <TableCell className="text-right">
                          {r.retryable && a.can_write ? <Button size="sm" variant="outline" disabled={act.isPending} onClick={() => act.mutate({ verb: `runs/${encodeURIComponent(r.task_id)}/retry`, done: tr("已重新运行这次事件") })}><RotateCw data-icon="inline-start" />{tr("重试")}</Button>
                            : r.task_id ? <Button variant="link" size="sm" className="h-auto px-0 max-sm:size-6" asChild><a href={`/activity/${r.task_id}`} aria-label={tr("查看对话")}><span className="max-sm:hidden">{tr("查看对话")}</span><ArrowUpRight className="sm:hidden" /></a></Button>
                            : <span className="text-muted-foreground">—</span>}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                  <FillerRows paged={paged} cols={4} />
                </TableBody>
              </Table>
            )}
            {paged.pages > 1 && <div className="border-t px-5 py-3"><TablePager paged={paged} /></div>}
          </CardContent>
        </Card>
      </DetailGrid>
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
  const detail = useQuery({ queryKey: ["automations", "one", id], queryFn: () => api<AutomationDetail>(path(id)) })
  if (detail.error) return <Alert variant="destructive"><CircleAlert /><AlertTitle>{tr("自动化加载失败")}</AlertTitle><AlertDescription>{errorText(detail.error)}</AlertDescription></Alert>
  if (!detail.data) return <div aria-busy="true" className="h-64" />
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
const draftOf = (t: CoreTrigger): Draft => {
  const key = draftKey++
  if (t.type === "schedule") { const rrule = String((t as { rrule: string }).rrule); return { key, type: "schedule", schedule: parseRule(rrule), rrule, tz: zoneOf(rrule) ?? localZone() } }
  if (t.type === "github") { const g = t as { repo: string; event: string; action?: string }; return { key, type: "github", repo: g.repo, event: g.event, action: g.action ?? "" } }
  if (t.type === "feishu_base") { const { base, table, watched_field, ...extra } = t as { base: string; table: string; watched_field: string }; return { key, type: "feishu_base", base, table, watched_field, extra } }
  return { key, type: "custom" }
}
const blankSchedule = (): Draft => ({ key: draftKey++, type: "schedule", schedule: { freq: "weekdays", days: [1], date: 1, time: "09:00" }, rrule: "", tz: localZone() })
const toCore = (d: Draft): CoreTrigger =>
  d.type === "schedule" ? { type: "schedule", rrule: d.schedule ? buildRule(d.schedule, d.tz) : d.rrule.trim() }
    : d.type === "github" ? { type: "github", repo: d.repo.trim(), event: d.event.trim(), ...(d.action.trim() ? { action: d.action.trim() } : {}) }
    : d.type === "feishu_base" ? { ...d.extra, type: "feishu_base", base: d.base.trim(), table: d.table.trim(), watched_field: d.watched_field.trim() }
    : { type: "custom" }
const GITHUB_EVENTS = ["push", "pull_request", "issues", "issue_comment", "release", "workflow_run"]
const DEFAULT_MODEL = "__default__"

function AutomationForm({ initial }: { initial?: AutomationDetail }) {
  const queries = useQueryClient()
  const access = useQuery({ queryKey: ["automations", "list"], queryFn: () => api<{ automations: CoreAutomation[] } & ModelAccess>("/api/automations"), enabled: !initial })
  const models: ModelAccess | undefined = initial ?? access.data
  const mcps = useQuery({ queryKey: ["automations", "mcp-options"], queryFn: () => api<{ resources: McpOption[] }>("/api/automations/mcp-options") })
  const [title, setTitle] = React.useState(initial?.title ?? "")
  const [goal, setGoal] = React.useState(initial?.goal ?? "")
  const [triggers, setTriggers] = React.useState<Draft[]>(() => initial ? initial.triggers.map(draftOf) : [blankSchedule()])
  const [model, setModel] = React.useState(initial?.model_override ?? DEFAULT_MODEL)
  const [scope, setScope] = React.useState<string[] | null>(initial ? initial.mcp_scope : null)
  const [filter, setFilter] = React.useState(initial?.webhook_filter ?? "")
  const [maxPerHour, setMaxPerHour] = React.useState(() => String(maxRuns(initial?.rate_limit) ?? ""))
  const [tried, setTried] = React.useState(false)
  // Every field the save sends, so changing only a trigger, the model or the scope is guarded too.
  const snapshot = () => JSON.stringify({ title, goal, t: triggers.map(toCore), model, scope, filter, maxPerHour })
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
      if (models?.can_choose_model) body.model = model === DEFAULT_MODEL ? null : model
      return initial ? api<{ id: string }>(path(initial.id), { method: "PATCH", body }) : api<{ id: string }>("/api/automations", { method: "POST", body })
    },
    onSuccess: (r) => guard.commit(() => { toast(initial ? tr("已保存") : tr("自动化已创建"), { description: title.trim() }); navigate(`automations/${r.id}`) }),
    onError: (e) => toast.error(errorText(e)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["automations"] }),
  })
  const set = (key: number, patch: Partial<Draft>) => setTriggers((all) => all.map((t) => t.key === key ? { ...t, ...patch } as Draft : t))
  const hasCustom = triggers.some((t) => t.type === "custom")
  const options = mcps.data?.resources ?? []
  return (
    <div className="flex flex-col gap-8">
      <DetailHead media={React.createElement(KIND_ICON[triggers[0]?.type ?? ""] ?? Zap, { className: "text-muted-foreground" })} title={title || tr("新建自动化")}
        editTitle={{ value: title, onChange: setTitle, label: tr("名称"), placeholder: tr("自动化名称"), invalid: tried && !title.trim() }} />
      <TopBar slot="actions"><EditActions saveLabel={initial ? tr("保存") : tr("创建")} onCancel={() => guard.discard(() => navigate(initial ? `automations/${initial.id}` : "automations"))} onSave={() => save.mutate()} onBlocked={() => setTried(true)} reason={reason ?? (save.isPending ? tr("保存中…") : undefined)} /></TopBar>
      <DetailGrid aside={
        <SidePanel>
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
          <Field>
            <FieldLabel htmlFor="a-max">{tr("每小时最多运行")}</FieldLabel>
            <Input id="a-max" inputMode="numeric" value={maxPerHour} onChange={(e) => setMaxPerHour(e.target.value.replace(/\D/g, ""))} placeholder={tr("不限")} />
            <FieldDescription className="text-xs">{tr("事件太多时多出来的会被跳过。")}</FieldDescription>
          </Field>
        </SidePanel>
      }>
        <Block title={tr("要做什么")} hint={tr("每次触发时 Stevin 按这段说明去做，结果发给你。")}>
          <CardContent className="border-t px-5 py-4"><Textarea value={goal} onChange={(e) => setGoal(e.target.value)} aria-label={tr("要做什么")} aria-invalid={tried && !goal.trim() || undefined} className="max-h-96 min-h-32 bg-sidebar dark:bg-sidebar" placeholder={tr("例如：汇总昨天新开的 issue，按模块分组发给我。")} /></CardContent>
        </Block>
        <Block title={tr("触发")} hint={tr("任何一个触发条件满足时都会运行。")} action={
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button size="sm" variant="outline"><Plus data-icon="inline-start" />{tr("添加触发")}</Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setTriggers((t) => [...t, blankSchedule()])}><CalendarClock />{tr("按时间")}</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setTriggers((t) => [...t, { key: draftKey++, type: "github", repo: "", event: "issues", action: "" }])}><GitBranch />GitHub</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setTriggers((t) => [...t, { key: draftKey++, type: "feishu_base", base: "", table: "", watched_field: "", extra: {} }])}><Table2 />{tr("多维表格")}</DropdownMenuItem>
                {!hasCustom && <DropdownMenuItem onSelect={() => setTriggers((t) => [...t, { key: draftKey++, type: "custom" }])}><Webhook />Webhook</DropdownMenuItem>}
              </DropdownMenuContent>
            </DropdownMenu>
          }>
          <CardContent className="flex flex-col gap-3 border-t px-5 py-4">
            {triggers.map((t) => <TriggerEditor key={t.key} t={t} onChange={(patch) => set(t.key, patch)} onRemove={() => setTriggers((all) => all.filter((x) => x.key !== t.key))} />)}
            {!triggers.length && <p className="text-sm text-muted-foreground">{tr("还没有触发条件。")}</p>}
          </CardContent>
        </Block>
        {hasCustom && <Block title={tr("Webhook 过滤")} hint={tr("只处理请求体匹配这个正则的事件；留空则全部处理。")}>
          <CardContent className="border-t px-5 py-4"><Input value={filter} onChange={(e) => setFilter(e.target.value)} className="font-mono text-sm" placeholder={'"status":\\s*"failed"'} aria-label={tr("Webhook 过滤")} /></CardContent>
        </Block>}
      </DetailGrid>
    </div>
  )
}

// A block of the page: a one-line head (its name, a quiet hint, an action) over its content.
function Block({ title, hint, action, children }: { title: string; hint?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className="flex min-h-11 items-center gap-3 py-1.5 pr-2 pl-5 text-sm">
        <span className="shrink-0 font-medium">{title}</span>
        {hint && <span className="min-w-0 truncate text-xs text-muted-foreground tabular-nums">{hint}</span>}
        {action && <span className="ml-auto flex shrink-0 items-center">{action}</span>}
      </div>
      {children}
    </Card>
  )
}

function TriggerEditor({ t, onChange, onRemove }: { t: Draft; onChange: (patch: Partial<Draft>) => void; onRemove: () => void }) {
  const Icon = KIND_ICON[t.type] ?? Zap
  const repos = useQuery({ queryKey: ["automations", "github-repos"], queryFn: () => api<{ repos: string[] | { full_name: string }[]; error?: string }>("/api/automations/github-repos"), enabled: t.type === "github", staleTime: 300_000 })
  const repoNames = (repos.data?.repos ?? []).map((r) => typeof r === "string" ? r : r.full_name)
  return (
    <div className="flex flex-col gap-3 rounded-lg border p-3">
      <div className="flex items-center gap-2 text-sm font-medium"><Icon className="size-4 text-muted-foreground" />{KIND_LABEL[t.type]}
        <Button variant="ghost" size="icon-sm" className="ml-auto text-muted-foreground" aria-label={tr("移除这个触发")} onClick={onRemove}><X /></Button>
      </div>
      {t.type === "schedule" && (t.schedule ? <ScheduleFields s={t.schedule} tz={t.tz} onChange={(schedule) => onChange({ schedule })} onRaw={() => onChange({ schedule: null, rrule: buildRule(t.schedule!, t.tz) })} />
        : <Field>
          <FieldDescription className="text-xs">{tr("这条规则用上面的选项说不出来，按原文编辑。")}</FieldDescription>
          <Textarea value={t.rrule} onChange={(e) => onChange({ rrule: e.target.value })} spellCheck={false} className="min-h-20 font-mono text-xs md:text-xs" aria-label="RRULE" />
          <RuleCheck rrule={t.rrule} />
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
          <MenuSelect value={t.event} onValueChange={(event) => onChange({ event })} label={tr("事件")} className="w-full" options={[...new Set([...GITHUB_EVENTS, t.event].filter(Boolean))].map((e) => ({ value: e, label: e }))} />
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
          <Field><FieldLabel htmlFor={`b-field-${t.key}`}>{tr("盯住的字段")}</FieldLabel><Input id={`b-field-${t.key}`} value={t.watched_field} onChange={(e) => onChange({ watched_field: e.target.value })} /></Field>
        </div>
        <FieldDescription className="text-xs">{tr("这个字段有了值就运行一次。")}</FieldDescription>
      </FieldGroup>}
      {t.type === "custom" && <p className="text-xs text-muted-foreground">{tr("创建后会有自己的地址和密钥，显示在自动化页面上。")}</p>}
    </div>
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
        <span className="pb-2 text-xs text-muted-foreground">{tz}</span>
      </div>
      {s.freq === "weekly" && <div className="flex flex-wrap gap-1.5" role="group" aria-label={tr("星期")}>
        {DAY_LABEL.map((d, i) => { const on = s.days.includes(i + 1); return <Button key={d} type="button" size="sm" variant={on ? "default" : "outline"} aria-pressed={on} className="w-9" onClick={() => onChange({ ...s, days: on ? s.days.filter((x) => x !== i + 1) : [...s.days, i + 1] })}>{d}</Button> })}
      </div>}
      <Button type="button" variant="link" size="sm" className="w-fit px-0 text-xs text-muted-foreground" onClick={onRaw}>{tr("改用 RRULE 原文")}</Button>
    </div>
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
