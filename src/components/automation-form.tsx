// Creating and editing an automation: what it does, its triggers and what it may use.
import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { CalendarClock, GitBranch, Plus, Table2, Webhook, X, Zap } from "lucide-react"
import { toast } from "@/lib/toast"
import { DetailGrid, DetailHead, EditActions, Facts, Panel, Section } from "@/components/detail"
import { useDraftGuard } from "@/components/draft-guard"
import { MenuSelect } from "@/components/menu-select"
import { TopBar } from "@/components/top-bar"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { DAY_LABEL, type Freq, type Schedule } from "@/lib/domain-labels"
import { lang, tr } from "@/i18n"
import { api, ApiError, errorText } from "@/lib/api"
import { automationsListQuery } from "@/lib/page-queries"
import { buildRule, githubTriggerEvents, localZone, nextRun, parseRule, zoneOf, type AutomationDetail, type BuiltinOption, type CoreTrigger, type McpOption, type ModelAccess } from "@/lib/automations"
import { recurrenceText } from "@/lib/trigger-copy"
import { navigate } from "@/lib/router"
import { useSession } from "@/session"
import { zoneLabel } from "@/lib/timezones"
import { builtinLabel, KIND_ICON, KIND_LABEL, maxRuns, path, zoneFor } from "@/components/automation-shared"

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
const blankSchedule = (zone: string): Draft => ({ key: draftKey++, type: "schedule", schedule: { freq: "weekdays", days: [1], date: 1, time: "09:00" }, rrule: "", tz: zone })
const toCore = (d: Draft): CoreTrigger =>
  d.type === "schedule" ? { type: "schedule", rrule: d.schedule ? buildRule(d.schedule, d.tz) : d.rrule.trim() }
    : d.type === "github" ? { type: "github", repo: d.repo.trim(), event: d.event.trim(), ...(d.action.trim() ? { action: d.action.trim() } : {}) }
    : d.type === "feishu_base" ? { ...d.extra, type: "feishu_base", base: d.base.trim(), table: d.table.trim(), watched_field: d.watched_field.trim() }
    : { type: "custom" }
const DEFAULT_MODEL = "__default__"

export function AutomationForm({ initial }: { initial?: AutomationDetail }) {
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
