import { useDraftGuard } from "@/components/draft-guard"
import { MenuSelect } from "@/components/menu-select"
import { ButtonGroup } from "@/components/ui/button-group"
import { useDemo } from "@/demo"
import { byName, OpenableTableRow, InlineEmpty, FillerRows, ListIcons, ListSearch, ListSort, ListTable, ListToolbar, LogoTile, NameCell, NoMatch, PageEmpty, RowMenu, TablePager, useListTools, usePaged } from "@/components/page-table"
import { useEffect, useRef, useState } from "react"
import { ArrowUpRight, Calendar, CirclePause, CirclePlay, Clock, Copy, Eye, KeyRound, GitBranch, Pencil, Play, Plus, Table2, Trash2, TriangleAlert, Webhook, Zap } from "lucide-react"
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"
import type React from "react"
import { toast } from "sonner"

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { InputGroup, InputGroupAddon } from "@/components/ui/input-group"
import { Item, ItemActions, ItemContent, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { StatusBadge } from "@/components/status"
import { announceSaved, DetailGrid, Prop, SidePanel, DetailHead, EditActions, HeadEdit, HeadMore, openDetail } from "@/components/detail"
import { FilterSelect } from "@/components/page-table"
import { TopBar } from "@/components/top-bar"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { automationCatalog, automations as seed, DAY_LABEL, integrations, mcpInstalled, people, tasks, ruleText, scheduleText, TRIGGER_LABEL, triggersOf, triggerText, type Automation, type Freq, type Notify, type Schedule, type Trigger, type TriggerKind } from "@/data"
import { SETTING_ROWS, SettingRow } from "@/components/settings"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"
import { InputGroupInput } from "@/components/ui/input-group"
import { Switch } from "@/components/ui/switch"
import { Separator } from "@/components/ui/separator"
import { Bell, Bot, MessagesSquare, Search, User, X } from "lucide-react"
import { tr } from "@/i18n"

const TRIGGER_ICON: Record<TriggerKind, typeof Clock> = { schedule: Clock, base: Table2, github: GitBranch, webhook: Webhook }
const MODELS = [{ value: "default", label: tr("默认（gpt-5.1）") }, { value: "gpt-5.1", label: "gpt-5.1" }, { value: "gpt-5.1-mini", label: "gpt-5.1-mini" }]
const LIMITS = [{ value: "none", label: tr("不限") }, { value: "5/10m", label: tr("10 分钟内最多 5 次") }, { value: "20/1h", label: tr("1 小时内最多 20 次") }]
const label = (opts: { value: string; label: string }[], v: string) => opts.find((o) => o.value === v)?.label ?? v

// What an automation may use: the connected integrations, then the connected MCP servers.
const TOOLS = [
  ...integrations.filter((i) => i.status === "connected").map((i) => ({ id: i.id, name: i.name, kind: tr("集成|类型") })),
  ...mcpInstalled.filter((m) => m.connected).map((m) => ({ id: `mcp:${m.id}`, name: m.name, kind: "MCP" })),
]
// Who can hear when a run finishes: the members with an account, and the group chats.
const GROUPS = [tr("全员群"), tr("研发群"), tr("销售群"), tr("客服群")]
const MEMBERS = people.filter((p) => p.account === "active").map((p) => p.name)
const NOTIFY_WHEN = [{ value: "always", label: tr("每次运行完") }, { value: "failed", label: tr("只在失败时") }]
const runAsOptions = (owner: string) => [{ value: "owner", label: tr("{0}（创建人）", [owner]) }, { value: "stevin", label: tr("Stevin 工作区账号") }]

// What an automation's form holds: its name and goal, whether it starts on, the model and
// rate limit, and its triggers (none yet on a new one; any one of them runs it).
type Draft = { name: string; goal: string; enabled: boolean; triggers: TriggerDraft[]; model: string; limit: string
  runAs: "owner" | "stevin"; tools: string[]; notify: (Notify & { key: number })[]; queue: boolean; memory: boolean }
// One trigger in the form: for a schedule the frequency, days (1–7 as strings, the ToggleGroup's
// values) or date and the time; for the other kinds the rule is written out (the table and
// event, the repository event) or, for a webhook, generated. The key keeps a row's identity.
type TriggerDraft = { key: number; trigger: TriggerKind; freq: Freq; days: string[]; date: string; hour: string; minute: string; rule: string }

let lastKey = 0
const blankTrigger = (trigger: TriggerKind): TriggerDraft => ({ key: ++lastKey, trigger, freq: "weekly", days: ["1"], date: "1", hour: "09", minute: "00", rule: "" })
const blank: Draft = { name: "", goal: "", enabled: true, triggers: [], model: "default", limit: "5/10m", runAs: "owner", tools: ["feishu"], notify: [], queue: false, memory: true }
// An automation's 设置 with their defaults filled in.
const settingsOf = (a: Automation) => ({ runAs: a.runAs ?? "owner", tools: a.tools ?? ["feishu"], notify: a.notify ?? [], queue: a.queue ?? false, memory: a.memory ?? true })
// The form's 设置 back onto an automation.
const settingsFrom = (d: Draft) => ({ runAs: d.runAs, tools: d.tools, notify: d.notify.map(({ to, when }) => ({ to, when })), queue: d.queue, memory: d.memory })

function triggerDraftOf(t: Trigger): TriggerDraft {
  const w = t.when
  const when = w ? { freq: w.freq, days: w.days.map(String), date: String(w.date), hour: w.time.slice(0, 2), minute: w.time.slice(3, 5) } : {}
  return { ...blankTrigger(t.trigger), ...when, rule: t.trigger === "schedule" ? "" : t.rule }
}
function draftOf(a: Automation): Draft {
  const st = settingsOf(a)
  return { ...blank, ...st, notify: st.notify.map((n) => ({ ...n, key: ++lastKey })), name: a.name, goal: a.goal, enabled: a.enabled, triggers: triggersOf(a).map(triggerDraftOf), model: a.model ?? "default", limit: a.limit ?? "5/10m" }
}

const whenOf = (t: TriggerDraft): Schedule => ({ freq: t.freq, days: t.days.map(Number).sort(), date: Number(t.date), time: `${t.hour}:${t.minute}` })
function ruleOf(t: TriggerDraft) {
  if (t.trigger === "webhook") return t.rule.startsWith("POST") ? t.rule : "POST /hooks/c41d…"
  return t.trigger === "schedule" ? "" : t.rule.trim()
}
const triggerOf = (t: TriggerDraft): Trigger => ({ trigger: t.trigger, rule: ruleOf(t), when: t.trigger === "schedule" ? whenOf(t) : undefined })
// The triggers back onto an automation: the first is its trigger / rule / when, the rest more.
function fromTriggers(ts: TriggerDraft[]): Pick<Automation, "trigger" | "rule" | "when" | "more"> {
  const [first, ...rest] = ts.map(triggerOf)
  return { trigger: first.trigger, rule: first.rule, when: first.when, more: rest.length ? rest : undefined }
}
const needsRule = (t: TriggerDraft) => (t.trigger === "base" || t.trigger === "github") && !t.rule.trim()

// What a click on 创建 / 保存 says while something is missing: the first thing, top to bottom.
const MISSING_TEXT = { name: tr("请输入自动化名称"), goal: tr("请描述需要完成的工作"), trigger: tr("请添加至少一个触发条件"), rule: tr("请补全触发条件") }
const MISSING = { create: MISSING_TEXT, save: MISSING_TEXT }
function missingOf(d: Draft, verb: keyof typeof MISSING) {
  const m = MISSING[verb]
  return !d.name.trim() ? m.name : !d.goal.trim() ? m.goal : !d.triggers.length ? m.trigger
    : d.triggers.some(needsRule) ? m.rule : undefined
}

const KINDS: { value: TriggerKind; label: string; hint: string; icon: typeof Clock }[] = [
  { value: "schedule", label: tr("按时间"), hint: tr("每天、工作日、每周或每月的某个时间"), icon: Calendar },
  { value: "base", label: tr("多维表格"), hint: tr("某张表新增或修改记录时"), icon: Table2 },
  { value: "github", label: "GitHub", hint: tr("仓库里有 PR、Issue 或发布时"), icon: GitBranch },
  { value: "webhook", label: "Webhook", hint: tr("别的系统向一个地址发请求时"), icon: Webhook },
]

const RULE_HINT: Record<"base" | "github", { label: string; placeholder: string }> = {
  base: { label: tr("表格和事件"), placeholder: tr("「销售线索」新增记录") },
  github: { label: tr("仓库事件"), placeholder: tr("main 分支 PR 合并") },
}

// A trigger as one sentence (每周 [一][三] 的 [09 时]:[00 分]), each part a small menu or
// field; the bin at the right removes it.
function TriggerRow({ d, set, onRemove }: { d: TriggerDraft; set: (p: Partial<TriggerDraft>) => void; onRemove: () => void }) {
  const kind = KINDS.find((k) => k.value === d.trigger)!
  const hm = <>
    <ButtonGroup aria-label={tr("时间")}>
      <MenuSelect size="sm" value={d.hour} onValueChange={(v) => set({ hour: v })} label={tr("时")} className="tabular-nums" contentClassName="max-h-64"
        options={Array.from({ length: 24 }, (_, h) => String(h).padStart(2, "0")).map((h) => ({ value: h, label: tr("{0} 时", [h]) }))} />
      <MenuSelect size="sm" value={d.minute} onValueChange={(v) => set({ minute: v })} label={tr("分")} className="tabular-nums" contentClassName="max-h-64"
        options={Array.from({ length: 12 }, (_, m) => String(m * 5).padStart(2, "0")).map((m) => ({ value: m, label: tr("{0} 分", [m]) }))} />
    </ButtonGroup>
  </>
  return (
    <Item variant="outline" className="flex-nowrap items-start p-3">
      <ItemMedia variant="icon" className="mt-1 size-5 [&_svg]:size-4! [&_svg]:text-muted-foreground"><kind.icon /></ItemMedia>
      <ItemContent className="min-w-0 gap-2.5">
        {d.trigger === "schedule" ? <>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-2 text-sm">
            <MenuSelect size="sm" value={d.freq} onValueChange={(v) => set({ freq: v as Freq })} label={tr("频率")} options={[
              { value: "daily", label: tr("每天") }, { value: "weekdays", label: tr("工作日") }, { value: "weekly", label: tr("每周") }, { value: "monthly", label: tr("每月") },
            ]} />
            {d.freq === "weekly" && <>
              {/* At least one day stays on: un-pressing the last one is ignored. */}
              <ToggleGroup type="multiple" variant="outline" size="sm" aria-label={tr("星期")} value={d.days} onValueChange={(v) => v.length && set({ days: v })}>
                {DAY_LABEL.map((x, i) => <ToggleGroupItem key={i} value={String(i + 1)} className="w-8 data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">{x}</ToggleGroupItem>)}
              </ToggleGroup>
              <span className="text-muted-foreground">{tr("的")}</span>
            </>}
            {d.freq === "monthly" && (
              <MenuSelect size="sm" value={d.date} onValueChange={(v) => set({ date: v })} label={tr("日期")} contentClassName="max-h-64"
                options={Array.from({ length: 28 }, (_, i) => ({ value: String(i + 1), label: tr("{0} 日", [i + 1]) }))} />
            )}
            {hm}
          </div>
          <p className="text-xs text-muted-foreground">{tr("{0} · 按工作区时区（Asia/Shanghai）", [scheduleText(whenOf(d))])}</p>
        </> : d.trigger === "webhook" ? <>
          <p className="text-sm">{tr("别的系统向这个地址发 POST 请求时运行")}</p>
          <Input aria-label={tr("接收地址")} readOnly value={d.rule.startsWith("POST") ? d.rule : ""} placeholder={tr("创建后生成")} className="h-8 font-mono text-xs md:text-xs" />
          <p className="text-xs text-muted-foreground">{tr("地址由 Stevin 生成，可以在 ⋯ 里轮换密钥。")}</p>
        </> : (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">{tr("当")}</span>
            <Input aria-label={RULE_HINT[d.trigger!].label} value={d.rule} onChange={(e) => set({ rule: e.target.value })} placeholder={RULE_HINT[d.trigger!].placeholder}
              className="h-8 w-auto min-w-0 flex-1 basis-56" />
            <span className="text-muted-foreground">{tr("时运行")}</span>
          </div>
        )}
      </ItemContent>
      <ItemActions className="-mr-1.5 self-start">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={tr("移除触发条件")} onClick={onRemove} className="text-muted-foreground hover:text-destructive"><Trash2 /></Button>
          </TooltipTrigger>
          <TooltipContent>{tr("移除触发条件")}</TooltipContent>
        </Tooltip>
      </ItemActions>
    </Item>
  )
}

// The form of 新建自动化 and of an automation's page in edit mode, laid out as the console's
// other second-level pages edit: cards in the main column (what it does; its triggers, any one
// of them runs it; the integrations it may use; who hears when it finishes), each card's title
// and line in its head and its add button at the head's right; the details at the side (model,
// rate limit, who it runs as) and 高级. The page head (the name, the switch) and 取消 / 创建 or
// 保存 in the top bar are the page's.
function AutomationForm({ d, set, strict, owner }: { d: Draft; set: (p: Partial<Draft>) => void; strict?: boolean; owner: string }) {
  const setTrigger = (key: number, p: Partial<TriggerDraft>) => set({ triggers: d.triggers.map((t) => (t.key === key ? { ...t, ...p } : t)) })
  const [q, setQ] = useState("")
  const tools = TOOLS.filter((t) => t.name.toLowerCase().includes(q.trim().toLowerCase()))
  const taken = new Set(d.notify.map((n) => n.to))
  return (
    // The side is the same grey panel as the automation's own page (and every second-level
    // page): its settings under a small grey heading, 高级 below a line.
    <DetailGrid aside={
      <SidePanel>
        <h3 className="text-xs text-muted-foreground">{tr("详情")}</h3>
        <FieldGroup>
            <Field>
              <FieldLabel>{tr("模型")}</FieldLabel>
              <MenuSelect value={d.model} onValueChange={(v) => set({ model: v })} label={tr("模型")} className="w-full" options={MODELS} />
            </Field>
            <Field>
              <FieldLabel>{tr("频率上限")}</FieldLabel>
              <MenuSelect value={d.limit} onValueChange={(v) => set({ limit: v })} label={tr("频率上限")} className="w-full" options={LIMITS} />
              <FieldDescription>{tr("超过上限的触发会被跳过，并记在运行记录里。")}</FieldDescription>
            </Field>
            <Field>
              <FieldLabel>{tr("以谁的身份运行")}</FieldLabel>
              <MenuSelect value={d.runAs} onValueChange={(v) => set({ runAs: v as Draft["runAs"] })} label={tr("以谁的身份运行")} className="w-full" options={runAsOptions(owner)} />
              <FieldDescription>{tr("Stevin 按这个账号的飞书权限读写；换成工作区账号后，不会因为创建人离开而停掉。")}</FieldDescription>
            </Field>
          </FieldGroup>
        <h3 className="border-t pt-5 text-xs text-muted-foreground">{tr("高级")}</h3>
          <FieldGroup className={SETTING_ROWS}>
            <SettingRow inline label={tr("同时触发时排队")} htmlFor="a-queue" description={tr("上一次还没跑完时，新的触发先等着，一次只跑一个。")}>
              <Switch id="a-queue" checked={d.queue} onCheckedChange={(v) => set({ queue: v })} />
            </SettingRow>
            <SettingRow inline label={tr("共享记忆")} htmlFor="a-memory" description={tr("这条自动化的每次运行共用一份记忆，比如记得上周已经汇报过的事。")}>
              <Switch id="a-memory" checked={d.memory} onCheckedChange={(v) => set({ memory: v })} />
            </SettingRow>
          </FieldGroup>
      </SidePanel>
    }>
      <Card>
        <CardHeader><CardTitle>{tr("做什么")}</CardTitle><CardDescription>{tr("描述每次触发后需要完成的工作。")}</CardDescription></CardHeader>
        <CardContent>
          <Field>
            <Textarea value={d.goal} onChange={(e) => set({ goal: e.target.value })} aria-label={tr("做什么")} aria-invalid={strict && !d.goal.trim() || undefined}
              placeholder={tr("用平常说话的方式写，比如：每周五下午汇总各项目进展，写成周报草稿发给我审阅。")} className="min-h-28" />
          </Field>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{tr("触发条件")}</CardTitle>
          <CardDescription>{d.triggers.length > 1 ? tr("满足任一触发条件时运行。") : tr("按计划时间或指定事件运行。")}</CardDescription>
          <CardAction>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm"><Plus data-icon="inline-start" />{tr("添加触发条件")}</Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-72">
                {KINDS.map((k) => (
                  <DropdownMenuItem key={k.value} onSelect={() => set({ triggers: [...d.triggers, blankTrigger(k.value)] })} className="items-start gap-2.5 py-2">
                    <k.icon className="mt-0.5" />
                    <span className="flex flex-col gap-0.5"><span>{k.label}</span><span className="text-xs text-muted-foreground">{k.hint}</span></span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </CardAction>
        </CardHeader>
        <CardContent>
          {d.triggers.length ? (
            <ItemGroup className="gap-2">
              {d.triggers.map((t) => (
                <TriggerRow key={t.key} d={t} set={(p) => setTrigger(t.key, p)} onRemove={() => set({ triggers: d.triggers.filter((x) => x.key !== t.key) })} />
              ))}
            </ItemGroup>
          ) : <InlineEmpty>{tr("点击「添加触发条件」开始。")}</InlineEmpty>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{tr("可用工具")}</CardTitle>
          <CardDescription>{tr("选择此自动化可使用的集成和 MCP 工具。未选择的工具不会被调用。")}</CardDescription>
          <CardAction className="flex h-5.5 items-center"><span className="text-xs text-muted-foreground tabular-nums">{tr("已选 {0} 个", [d.tools.length])}</span></CardAction>
        </CardHeader>
        <CardContent>
          <div className="overflow-hidden rounded-lg border">
            <InputGroup className="rounded-none border-0 border-b shadow-none has-[[data-slot=input-group-control]:focus-visible]:ring-0">
              <InputGroupAddon><Search /></InputGroupAddon>
              <InputGroupInput value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("搜索集成和 MCP…")} aria-label={tr("搜索集成和 MCP")} />
            </InputGroup>
            {tools.length ? tools.map((t) => (
              <FieldLabel key={t.id} className="w-full! cursor-pointer gap-0 rounded-none! border-0! font-normal has-data-checked:bg-transparent hover:bg-accent/50 [&+&]:border-t!">
                <Field orientation="horizontal" className="items-center gap-3 px-3! py-2.5!">
                <Checkbox checked={d.tools.includes(t.id)} onCheckedChange={(c) => set({ tools: c ? [...d.tools, t.id] : d.tools.filter((x) => x !== t.id) })} />
                <span className="min-w-0 flex-1 truncate">{t.name}</span>
                <Badge variant="secondary" className="font-normal">{t.kind}</Badge>
                </Field>
              </FieldLabel>
            )) : <p className="px-3 py-4 text-center text-muted-foreground">{tr("未找到与「{0}」匹配的集成或 MCP。", [q.trim()])}</p>}
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{tr("完成后通知")}</CardTitle>
          <CardDescription>{tr("选择运行结束后接收飞书通知的成员或群聊。")}</CardDescription>
          <CardAction>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm"><Plus data-icon="inline-start" />{tr("添加通知")}</Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="max-h-72 min-w-44">
                {([[tr("成员"), [owner, ...MEMBERS.filter((m) => m !== owner)]], [tr("群聊"), GROUPS]] as [string, string[]][]).map(([title, xs], i) => {
                  const left = xs.filter((x) => !taken.has(x))
                  return left.length ? (
                    <DropdownMenuGroup key={title}>
                      {i > 0 && <DropdownMenuSeparator />}
                      <DropdownMenuLabel className="text-xs text-muted-foreground">{title}</DropdownMenuLabel>
                      {left.map((x) => (
                        <DropdownMenuItem key={x} onSelect={() => set({ notify: [...d.notify, { key: ++lastKey, to: x, when: "always" }] })}>
                          {i ? <MessagesSquare /> : <User />}{x === owner ? tr("{0}（创建人）", [x]) : x}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuGroup>
                  ) : null
                })}
              </DropdownMenuContent>
            </DropdownMenu>
          </CardAction>
        </CardHeader>
        <CardContent>
          {d.notify.length ? (
            <ItemGroup className="gap-2">
              {d.notify.map((n) => (
                <Item key={n.key} variant="outline" size="sm" className="flex-nowrap py-2">
                  <ItemMedia variant="icon" className="[&_svg]:text-muted-foreground">{GROUPS.includes(n.to) ? <MessagesSquare /> : <Bell />}</ItemMedia>
                  <ItemContent className="min-w-0"><ItemTitle className="truncate font-normal">{n.to}</ItemTitle></ItemContent>
                  <ItemActions className="gap-1">
                    <MenuSelect size="sm" value={n.when} onValueChange={(v) => set({ notify: d.notify.map((x) => (x.key === n.key ? { ...x, when: v as Notify["when"] } : x)) })} label={tr("什么时候通知")} align="end" options={NOTIFY_WHEN} />
                    <Button variant="ghost" size="icon-sm" aria-label={tr("移除 {0} 的通知", [n.to])} onClick={() => set({ notify: d.notify.filter((x) => x.key !== n.key) })} className="text-muted-foreground hover:text-destructive"><X /></Button>
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          ) : <InlineEmpty>{tr("尚未设置通知。")}</InlineEmpty>}
        </CardContent>
      </Card>
    </DetailGrid>
  )
}

// The list's 近 30 天 strip uses the same result colors as the detail chart.
function RunStrip({ a, muted = false }: { a: Automation; muted?: boolean }) {
  const days = runsOf(a, 30).days
  const total = days.reduce((n, d) => n + d.ok + d.failed + d.skipped, 0)
  const failures = days.reduce((n, d) => n + d.failed, 0)
  if (!total) return <span className="text-xs text-muted-foreground">—</span>
  return (
    <div role="img" aria-label={`${muted ? `${tr("已停用")}，` : ""}${tr("近 30 天 {0} 次，{1} 次失败", [total, failures])}`} className="flex w-32 items-end gap-px">
      {days.map((d) => {
        const hasRuns = d.ok + d.failed + d.skipped > 0
        const tone = muted ? (hasRuns ? "bg-muted-foreground/30" : "bg-muted-foreground/15") : d.failed ? "bg-destructive" : d.skipped ? "bg-chart-3" : d.ok ? "bg-chart-2" : "bg-muted-foreground/15"
        return <span key={d.k} aria-hidden="true" className={cn(d.failed ? "h-4" : "h-2.5", "min-w-[3px] flex-1 rounded-[1px]", tone)} />
      })}
    </div>
  )
}

// An automation's runs (illustrative, derived from its id): for each of the last 90 days, how
// many went through, failed or were skipped (over the rate limit), and the credits they used;
// a schedule runs on its own days, the other kinds as often as its 7-day count says. Today is
// 10月25日 in the demo.
type Result = "ok" | "failed" | "skipped"
type Day = { k: number; date: string; ok: number; failed: number; skipped: number; credits: number }
type Run = { id: string; k: number; at: string; result: Result; t: number; note?: string; took: string }
const TODAY = [2026, 9, 25] as const
const dateOf = (k: number) => new Date(TODAY[0], TODAY[1], TODAY[2] - k)
const dayName = (k: number) => (k === 0 ? tr("今天") : k === 1 ? tr("昨天") : tr("{0}月{1}日", [dateOf(k).getMonth() + 1, dateOf(k).getDate()]))
const never = (a: Automation) => a.runs7d === 0 && a.last === tr("尚未运行")

function onSchedule(w: Schedule, k: number) {
  const d = dateOf(k), dow = d.getDay() || 7
  return w.freq === "daily" || (w.freq === "weekdays" && dow <= 5) || (w.freq === "weekly" && w.days.includes(dow)) || (w.freq === "monthly" && d.getDate() === w.date)
}

function runsOf(a: Automation, span: number): { days: Day[]; runs: Run[] } {
  const ts = triggersOf(a)
  const days: Day[] = []
  const runs: Run[] = []
  const firedFor = (k: number) => never(a) ? ts.map(() => 0) : ts.map((t, i) => {
    if (t.trigger === "schedule" && t.when) return onSchedule(t.when, k) ? 1 : 0
    const rate = (i === 0 ? a.runs7d : 2) / 7
    return rate >= 1 ? Math.round(rate * (0.6 + ((a.id * 13 + k * 7 + i) % 9) / 10)) : (a.id * 31 + k * 17 + i * 5) % 7 < rate * 7 ? 1 : 0
  })
  const newestK = Array.from({ length: span }, (_, k) => k).find((k) => firedFor(k).some(Boolean))
  for (let k = span - 1; k >= 0; k--) {
    // How many times each trigger fired that day.
    const fired = firedFor(k)
    const total = fired.reduce((x, y) => x + y, 0)
    const skipped = a.runs7d >= 20 && (a.id + k * 5) % 13 === 0 ? 2 : 0
    const failed = total && (k === newestK ? !a.lastOk : (a.id + k * 11) % 29 === 0) ? 1 : 0
    const failureIndex = k === newestK && !a.lastOk ? total + skipped - 1 : 0
    days.push({ k, date: `${dateOf(k).getMonth() + 1}/${dateOf(k).getDate()}`, ok: total - failed, failed, skipped, credits: total * (3 + (a.id % 5)) })
    // That day's runs, newest first once reversed below.
    let n = 0
    fired.forEach((c, t) => {
      for (let j = 0; j < c + (t === 0 ? skipped : 0); j++) {
        const sched = ts[t].trigger === "schedule" && ts[t].when
        const h = sched ? ts[t].when!.time : `${String(9 + ((a.id + k * 3 + j * 2) % 9)).padStart(2, "0")}:${String((a.id * 7 + k * 13 + j * 17) % 60).padStart(2, "0")}`
        const result: Result = failed && (k === newestK && !a.lastOk ? n === failureIndex : n === 0) ? "failed" : j >= c ? "skipped" : "ok"
        runs.push({
          id: `${k}-${t}-${j}`, k, at: `${dayName(k)} ${h}`, result, t,
          note: result === "failed" ? tr("写入操作没有权限") : result === "skipped" ? tr("超过频率上限，已跳过") : undefined,
          took: result === "skipped" ? "—" : tr("{0} 秒", [12 + ((a.id * 7 + k * 13 + j) % 40)]),
        })
        n++
      }
    })
  }
  return { days, runs: runs.reverse() }
}

const RANGES = [{ value: "7", label: tr("近 7 天") }, { value: "30", label: tr("近 30 天") }, { value: "90", label: tr("近 90 天") }]
const RESULT_LABEL: Record<Result, string> = { ok: tr("完成|结果"), failed: tr("失败"), skipped: tr("跳过|结果") }
const RESULT_TONE = { ok: "ok", failed: "bad", skipped: "idle" } as const
const runsConfig = {
  ok: { label: tr("完成|结果"), color: "var(--chart-2)" },
  failed: { label: tr("失败"), color: "var(--destructive)" },
  skipped: { label: tr("跳过|结果"), color: "var(--chart-3)" },
} satisfies ChartConfig
const usageConfig = { credits: { label: tr("积分"), color: "var(--chart-1)" } } satisfies ChartConfig
const PAGE = 8

// A person, a group chat or a trigger in the side panel: a small tile, then the name.
function Who({ name, icon, note }: { name: React.ReactNode; icon?: React.ReactNode; note?: string }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <LogoTile size="sm" className="text-muted-foreground">{icon ?? <User />}</LogoTile>
      <span className="min-w-0 truncate">{name}</span>
      {note && <span className="shrink-0 text-xs text-muted-foreground">{note}</span>}
    </span>
  )
}

export function AutomationsPage({ sub }: { sub?: string }) {
  const { fresh } = useDemo()
  const [items, setItems] = useState(() => (fresh ? [] : [...seed]))
  const [deleting, setDeleting] = useState<Automation | null>(null)
  useEffect(() => {
    const on = () => { location.hash = "automations/new" }
    window.addEventListener("hl:new-automation", on)
    return () => window.removeEventListener("hl:new-automation", on)
  }, [])
  const toggle = (id: number, on: boolean) => { const source = seed.find((a) => a.id === id); if (source) source.enabled = on; setItems((all) => all.map((a) => (a.id === id ? { ...a, enabled: on } : a))) }
  const remove = (id: number) => {
    const index = seed.findIndex((a) => a.id === id)
    if (index >= 0) seed.splice(index, 1)
    setItems((all) => all.filter((a) => a.id !== id))
    toast(tr("已删除这条自动化"))
  }
  // As skills and MCP: 已添加 (yours) and 可添加 (templates the workspace can add).
  const [view, setView] = useState("yours")
  const [added, setAdded] = useState<string[]>([])
  const catalog = automationCatalog.filter((t) => !added.includes(t.key))
  type Row = Automation | (typeof automationCatalog)[number]
  const tools = useListTools<Row>(view === "yours" ? items : catalog, (r) => `${r.name} ${r.goal}`, byName((r: Row) => r.name))
  const paged = usePaged<Row>(tools.rows, `${view}|${tools.key}`)
  const shown = sub ? items.find((a) => String(a.id) === sub) : undefined
  // A save writes into the automation itself (the shell's breadcrumb and ⌘K read the same list).
  const save = (a: Automation, patch: Partial<Automation>) => { Object.assign(a, patch); const source = seed.find((x) => x.id === a.id); if (source) Object.assign(source, patch); setItems((all) => [...all]); announceSaved() }
  const create = (d: Draft) => {
    const a: Automation = { id: Math.max(0, ...items.map((x) => x.id), ...seed.map((x) => x.id)) + 1, name: d.name.trim(), goal: d.goal.trim(), ...fromTriggers(d.triggers), ...settingsFrom(d), enabled: d.enabled, last: tr("尚未运行"), lastOk: true, runs7d: 0, owner: tr("陈思远"), model: d.model, limit: d.limit }
    seed.unshift(a)
    setItems((all) => [a, ...all])
    location.hash = `automations/${a.id}`
    toast(tr("自动化已创建"), { description: a.name })
  }
  // 复制一份: the same automation, off, never run, opened at once.
  const duplicate = (src: Automation) => {
    const a: Automation = { ...src, id: Math.max(0, ...items.map((x) => x.id), ...seed.map((x) => x.id)) + 1, name: tr("{0}（副本）", [src.name]), enabled: false, last: tr("尚未运行"), lastOk: true, runs7d: 0, owner: tr("陈思远") }
    seed.unshift(a)
    setItems((all) => [a, ...all])
    location.hash = `automations/${a.id}`
    toast(tr("副本已创建，默认停用"), { description: a.name })
  }
  // 添加 a template: it joins yours switched off, so its triggers and recipients get a look first.
  const add = (t: (typeof automationCatalog)[number]) => {
    const { key, ...rest } = t
    const a: Automation = { ...rest, id: Math.max(0, ...items.map((x) => x.id), ...seed.map((x) => x.id)) + 1, enabled: false, last: tr("尚未运行"), lastOk: true, runs7d: 0, owner: tr("陈思远") }
    seed.unshift(a)
    setItems((all) => [a, ...all])
    setAdded((k) => [...k, key])
    toast(tr("已添加 {0}", [a.name]), { description: tr("默认停用。请检查触发条件后再启用。"), action: { label: tr("查看"), onClick: () => openDetail("automations", a.id) } })
  }
  if (sub === "new") return <NewAutomation onCreate={create} />
  if (shown) return <AutomationDetail key={shown.id} a={shown} onToggle={(on) => toggle(shown.id, on)} onSave={(p) => save(shown, p)} onCancel={() => { remove(shown.id); location.hash = "automations" }} onDuplicate={() => duplicate(shown)} />

  const empty = (
    <PageEmpty icon={<Zap />} title={tr("创建第一个自动化")} description={tr("选择模板，设置时间或触发条件，再启用自动化。")}>
      <Button variant="secondary" onClick={() => setView("discover")}>{tr("查看可添加的自动化")}</Button>
    </PageEmpty>
  )

  return (
    <div className="flex flex-col gap-4">
      <ListToolbar value={view} onValueChange={setView} tabs={[
        { value: "yours", label: tr("已添加|自动化"), count: items.length },
        { value: "discover", label: tr("可添加|自动化"), count: catalog.length },
      ]}>
        {/* Search and sort when populated; 新建自动化 stays on the segments' line. */}
        {!(view === "yours" && !items.length) && <ListIcons>
          <ListSearch value={tools.q} onChange={tools.setQ} label={tr("搜索自动化")} />
          <ListSort value={tools.sort} onValueChange={tools.setSort} options={byName((r: Row) => r.name)} />
        </ListIcons>}
        <Button onClick={() => { location.hash = "automations/new" }}><Plus data-icon="inline-start" />{tr("新建自动化")}</Button>
      </ListToolbar>
      {view === "yours" && !items.length ? empty : !paged.rows.length ? <NoMatch onClear={tools.searching ? () => tools.setQ("") : undefined} /> : (
      <ListTable>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>{tr("名称")}</TableHead>
            {view === "yours" ? (<>
              <TableHead className="hidden w-36 md:table-cell">{tr("近 30 天")}</TableHead>
              <TableHead className="hidden w-36 sm:table-cell">{tr("上次触发")}</TableHead>
            </>) : (
              <TableHead className="hidden w-56 md:table-cell">{tr("触发条件")}</TableHead>
            )}
            {view === "discover" && <TableHead className="w-24" />}
            <TableHead className="w-12"><span className="sr-only">{tr("操作")}</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {paged.rows.map((r) => {
            const Icon = TRIGGER_ICON[r.trigger]
            if (!("id" in r)) return (
              <TableRow key={r.key}>
                <TableCell className="max-w-0"><NameCell media={<LogoTile><Icon /></LogoTile>} title={r.name} sub={r.goal} /></TableCell>
                <TableCell className="hidden md:table-cell max-w-0 truncate text-muted-foreground!">{`${TRIGGER_LABEL[r.trigger]} · ${triggerText(r)}`}</TableCell>
                <TableCell><Button size="sm" variant="outline" onClick={() => add(r)}>{tr("添加")}</Button></TableCell>
                <TableCell><RowMenu items={[{ label: tr("添加"), icon: Plus, onSelect: () => add(r) }]} /></TableCell>
              </TableRow>
            )
            const a = r
            return (
              <OpenableTableRow key={a.id} className={cn(!a.enabled && "grayscale [&_td]:text-muted-foreground [&_td_.text-foreground]:text-muted-foreground [&_td_svg]:text-muted-foreground")} onOpen={() => openDetail("automations", a.id)}>
                <TableCell className="max-w-0"><NameCell media={<LogoTile><Icon /></LogoTile>} title={a.name} sub={<span className="flex min-w-0 items-center gap-2"><span className="truncate">{`${TRIGGER_LABEL[a.trigger]} · ${ruleText(a)}${a.more?.length ? tr(" 等 {0} 个触发条件", [a.more.length + 1]) : ""}`}</span>{!a.enabled && <span className="shrink-0 text-xs text-muted-foreground">· {tr("已停用")}</span>}</span>} /></TableCell>
              <TableCell className="hidden md:table-cell"><RunStrip a={a} muted={!a.enabled} /></TableCell>
                <TableCell className="hidden sm:table-cell text-muted-foreground! tabular-nums">{a.last}</TableCell>
                <TableCell>
                  <RowMenu items={[
                    { label: tr("查看详情"), icon: Eye, onSelect: () => openDetail("automations", a.id) },
                    { label: tr("立即运行"), icon: Play, onSelect: () => toast(tr("已开始运行：{0}", [a.name])) },
                    { label: a.enabled ? tr("停用") : tr("启用"), icon: a.enabled ? CirclePause : CirclePlay, onSelect: () => toggle(a.id, !a.enabled) },
                    "separator",
                    { label: tr("删除"), icon: Trash2, destructive: true, onSelect: () => setDeleting(a) },
                  ]} />
                </TableCell>
              </OpenableTableRow>
            )
          })}
          <FillerRows paged={paged} cols={4} />
        </TableBody>
      </ListTable>
      )}
      <TablePager paged={paged} />
      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr("删除这条自动化？")}</AlertDialogTitle>
            <AlertDialogDescription>{tr("「{0}」会被删除，它建过的 webhook 会一起撤掉。这一步不能撤销。", [deleting?.name])}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("取消")}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => { remove(deleting!.id); setDeleting(null) }}>{tr("删除")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

// 新建自动化 as a page of its own (#automations/new), the same form as editing: the name is
// the head's input, the switch says whether it starts on, 取消 and 创建 in the sticky top bar (创建 off,
// and the reason beside it, until the name, what it does and a trigger are there).
function NewAutomation({ onCreate }: { onCreate: (d: Draft) => void }) {
  const [d, setD] = useState<Draft>(blank)
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }))
  const guard = useDraftGuard(JSON.stringify(d) !== JSON.stringify(blank))
  const missing = missingOf(d, "create")
  // After a blocked 创建, the fields still empty are marked.
  const [tried, setTried] = useState(false)
  const Icon = d.triggers.length ? TRIGGER_ICON[d.triggers[0].trigger] : Zap
  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media={<Icon className={d.triggers.length ? undefined : "text-muted-foreground"} />}
        title={d.name}
        editTitle={{ value: d.name, onChange: (v) => set({ name: v }), label: tr("名称"), placeholder: tr("输入自动化名称"), invalid: tried && !d.name.trim() }}
      />
      {/* The switch, 取消 and 创建 stay in reach however far the form scrolls. */}
      <TopBar slot="actions">
        <>
          <label className="flex items-center gap-2">
            <span className="max-sm:hidden">{tr("创建后启用")}</span>
            <Switch checked={d.enabled} onCheckedChange={(on) => set({ enabled: on })} aria-label={tr("创建后启用")} />
          </label>
          <Separator orientation="vertical" className="mx-1 h-5" />
          <EditActions saveLabel={tr("创建")} onCancel={() => guard.discard(() => { location.hash = "automations" })} onSave={() => guard.commit(() => onCreate(d))} onBlocked={() => setTried(true)} reason={missing} />
        </>
      </TopBar>
      <AutomationForm d={d} set={set} strict={tried} owner={tr("陈思远")} />
    </div>
  )
}

// An automation's own page (#automations/41): its trigger's tile, its name, the on/off switch and who made it in
// the head, with 编辑 and ⋯. The main column is its runs over a range (运行情况: a bar a day,
// by result; 用量: the credits) and the run record below (filter by result, 立即运行, each
// run's trigger, time and 查看对话); the side is a plain list of its properties, its triggers
// and what it does, as a quote.
function AutomationDetail({ a, onToggle, onSave, onCancel, onDuplicate }: { a: Automation; onToggle: (on: boolean) => void; onSave: (p: Partial<Automation>) => void; onCancel: () => void; onDuplicate: () => void }) {
  const [confirm, setConfirm] = useState(false)
  const [edit, setEdit] = useState<Draft | null>(null)
  const set = (p: Partial<Draft>) => setEdit((d) => d && { ...d, ...p })
  const [base, setBase] = useState("")
  // A draft as text without the rows' keys, to tell whether anything changed.
  const text = (d: Draft) => JSON.stringify(d, (k, v) => (k === "key" ? undefined : v))
  const guard = useDraftGuard(!!edit && text(edit) !== base)
  const startEdit = () => { const d = draftOf(a); setEdit(d); setBase(text(d)) }
  const missing = edit ? missingOf(edit, "save") ?? (text(edit) === base ? tr("没有改动") : undefined) : undefined
  // The tile shows the first trigger's kind (while editing, the form's).
  const first = edit ? edit.triggers[0]?.trigger : a.trigger
  const Icon = first ? TRIGGER_ICON[first] : Zap
  const run = () => toast(tr("已开始运行：{0}", [a.name]))
  const saveEdit = () => {
    if (!edit || missing) return
    guard.commit(() => onSave({ name: edit.name.trim(), goal: edit.goal.trim(), ...fromTriggers(edit.triggers), ...settingsFrom(edit), model: edit.model, limit: edit.limit }))
    setEdit(null)
    toast(tr("已保存"), { description: edit.name.trim() })
  }
  const [tab, setTab] = useState("runs")
  const [range, setRange] = useState("30")
  const [result, setResult] = useState("all")
  const runLog = useRef<HTMLDivElement>(null)
  const [shownCount, setShownCount] = useState(PAGE)
  const { days, runs } = runsOf(a, Number(range))
  const ts = triggersOf(a)
  const st = settingsOf(a)
  const failedTask = !a.lastOk ? tasks.find((task) => task.automation === a.id && task.status === "failed") : undefined
  const total = days.reduce((x, d) => x + d.ok + d.failed, 0)
  // One decimal below 100, so a single failure never reads as 100%.
  const okRate = total ? Math.floor((days.reduce((x, d) => x + d.ok, 0) / total) * 1000) / 10 : 0
  const credits = days.reduce((x, d) => x + d.credits, 0)
  const failureCount = runs.filter((r) => r.result === "failed").length
  const listed = runs.filter((r) => result === "all" || r.result === result)
  const rangeLabel = label(RANGES, range)
  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media={<Icon className={first ? undefined : "text-muted-foreground"} />}
        title={a.name}
        editTitle={edit ? { value: edit.name, onChange: (v) => set({ name: v }), label: tr("名称"), invalid: !edit.name.trim() } : undefined}
        // As the console's skill and plugin pages: who made it · its triggers · when it changed
        // on one grey line; 编辑, ⋯ and the switch at the far right, all one height.
        toggle={{ checked: a.enabled, onCheckedChange: onToggle, label: a.enabled ? tr("停用 {0}", [a.name]) : tr("启用 {0}", [a.name]) }}
        meta={<>
          {!a.lastOk && <span className="text-destructive">{tr("上次失败 · {0}", [a.last])}</span>}
          <span>{ts.length > 1 ? tr("{0} 个触发条件", [ts.length]) : TRIGGER_LABEL[a.trigger]}</span>
          <span>{tr("{0}月{1}日更新", [10, Math.min(TODAY[2], a.id - 20 + (a.id % 5))])}</span>
          {!a.enabled && <span>{tr("已停用")}</span>}
        </>}
        actions={edit ? undefined : <>
          <span className="max-sm:hidden"><HeadEdit onClick={startEdit} /></span>
          <Button variant="outline" size="sm" onClick={run} className="sm:hidden"><Play data-icon="inline-start" />{tr("立即运行")}</Button>
          <HeadMore>
              <DropdownMenuItem className="sm:hidden" onSelect={startEdit}><Pencil />{tr("编辑")}</DropdownMenuItem>
              <DropdownMenuSeparator className="sm:hidden" />
              <DropdownMenuItem onSelect={run}><Play />{tr("立即运行")}</DropdownMenuItem>
              <DropdownMenuItem onSelect={onDuplicate}><Copy />{tr("复制一份")}</DropdownMenuItem>
              {ts.some((t) => t.trigger === "webhook") && <DropdownMenuItem onSelect={() => toast(tr("已轮换密钥"))}><KeyRound />{tr("轮换密钥")}</DropdownMenuItem>}
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setConfirm(true)}><Trash2 />{tr("删除")}</DropdownMenuItem>
          </HeadMore>
        </>}
      />

      {/* Edit mode: the page becomes the same form as 新建自动化; the run history steps aside
          until saved. 取消 and 保存 sit in the sticky top bar. */}
      {edit && <TopBar slot="actions"><EditActions onCancel={() => guard.discard(() => setEdit(null))} onSave={saveEdit} reason={missing} /></TopBar>}
      {edit ? (
        <AutomationForm d={edit} set={set} strict owner={a.owner} />
      ) : (
      <DetailGrid aside={
        // The side is one grey panel: each property a small label over its value, people and
        // group chats with a small tile, as the console's skill page has it.
        <SidePanel>
          {/* What it does heads the panel, as a skill's 做什么 and an integration's 简介. */}
          <Prop label={tr("做什么")}><span className="whitespace-pre-line">{a.goal}</span></Prop>
          {st.runAs === "owner" ? (
            <Prop label={tr("创建人和运行身份")}>
              <Who name={a.owner} />
              <span className="text-xs text-muted-foreground">{tr("创建于 10月{0}日 · 以 TA 的身份运行", [a.id - 20])}</span>
            </Prop>
          ) : (
            <>
              <Prop label={tr("创建人")}><Who name={a.owner} /><span className="text-xs text-muted-foreground">{tr("创建于 10月{0}日", [a.id - 20])}</span></Prop>
              <Prop label={tr("运行身份")}><Who name={tr("Stevin 工作区账号")} icon={<Bot />} /></Prop>
            </>
          )}
          <Prop label={tr("触发条件")}>
            {ts.map((t, i) => {
              const I = TRIGGER_ICON[t.trigger]
              return <Who key={i} icon={<I />} name={<span className={cn(t.trigger === "webhook" && "font-mono text-xs")}>{triggerText(t)}</span>} />
            })}
            {ts.length > 1 && <span className="text-xs text-muted-foreground">{tr("满足任意一个就运行")}</span>}
          </Prop>
          <Prop label={tr("上次触发")}><span>{a.last}{!a.lastOk && <span className="text-destructive">{tr(" · 失败")}</span>}</span></Prop>
          <Prop label={tr("模型和频率上限")}><span>{label(MODELS, a.model ?? "default")}</span><span className="text-xs text-muted-foreground">{label(LIMITS, a.limit ?? "5/10m")}</span></Prop>
          <Prop label={tr("可用工具")}>
            <div className="flex flex-wrap gap-1.5">{st.tools.map((id) => <Badge key={id} variant="outline" className="bg-background font-normal">{TOOLS.find((t) => t.id === id)?.name ?? id}</Badge>)}</div>
          </Prop>
          <Prop label={tr("完成后通知")}>
            {st.notify.length ? st.notify.map((n) => (
              <Who key={n.to} name={n.to} icon={GROUPS.includes(n.to) ? <MessagesSquare /> : undefined} note={n.when === "failed" ? tr("只在失败时") : undefined} />
            )) : <span className="text-muted-foreground">{tr("不通知")}</span>}
          </Prop>
        </SidePanel>
      }>
        {!a.lastOk && (
          <Alert variant="destructive" className="border-destructive/30 bg-destructive/5 px-3 py-3 dark:bg-destructive/10">
            <TriangleAlert />
            <AlertTitle>{tr("上次运行失败")}</AlertTitle>
            <AlertDescription className="!text-foreground/80">{tr("飞书多维表格「销售线索」返回 403：Stevin 没有这张表的写入权限。")}</AlertDescription>
            {failedTask && <Button variant="outline" size="sm" asChild className="col-start-2 w-fit"><a href={`#activity/${failedTask.id}`}>{tr("查看对话")}<ArrowUpRight data-icon="inline-end" /></a></Button>}
          </Alert>
        )}
        <section className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <Tabs value={tab} onValueChange={setTab}>
              <TabsList>
                <TabsTrigger value="runs" aria-controls={undefined} className="px-3">{tr("运行情况")}</TabsTrigger>
                <TabsTrigger value="usage" aria-controls={undefined} className="px-3">{tr("用量")}</TabsTrigger>
              </TabsList>
            </Tabs>
            <MenuSelect value={range} onValueChange={(v) => { setRange(v); setShownCount(PAGE) }} options={RANGES} label={tr("时间范围")} align="end" className="ml-auto" />
          </div>
          <Card>
            <CardHeader>
              <CardTitle className="tabular-nums">
                {tab === "runs"
                  ? total ? tr("{0} 次 · 成功率 {1}%", [total, okRate]) : tr("{0}没有运行", [rangeLabel])
                  : tr("{0} 积分 · 平均每次 {1}", [credits.toLocaleString(), total ? Math.round(credits / total) : 0])}
              </CardTitle>
              <CardDescription>{rangeLabel}</CardDescription>
              {tab === "runs" && failureCount > 0 && <CardAction><Button variant="outline" size="sm" onClick={() => { setResult("failed"); setShownCount(PAGE); requestAnimationFrame(() => { runLog.current?.scrollIntoView({ behavior: "smooth", block: "start" }); runLog.current?.focus({ preventScroll: true }) }) }}>{tr("查看失败记录 {0}", [failureCount])}</Button></CardAction>}
            </CardHeader>
            <CardContent>
              {tab === "runs" ? (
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
              ) : (
                <ChartContainer config={usageConfig} className="aspect-auto h-44 w-full">
                  <BarChart data={days} margin={{ left: -8, right: 4 }}>
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="date" tickLine={false} axisLine={false} minTickGap={24} />
                    <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={40} />
                    <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
                    <Bar dataKey="credits" fill="var(--color-credits)" radius={[2, 2, 0, 0]} maxBarSize={18} />
                  </BarChart>
                </ChartContainer>
              )}
            </CardContent>
          </Card>
        </section>
        {/* The run log: a little more room than other cards (20 at the sides, taller rows) and
            one line a run; why a run failed or was skipped is the result's tooltip. */}
        <Card ref={runLog} tabIndex={-1} aria-label={tr("运行记录")} className="scroll-mt-16 outline-none focus-visible:ring-2 focus-visible:ring-ring [--card-spacing:--spacing(5)]">
          <CardHeader>
            <CardTitle>{tr("运行记录")}</CardTitle>
            <CardDescription>{runs.length ? tr("{0} · {1} 条", [rangeLabel, runs.length]) : tr("尚无运行记录")}</CardDescription>
            <CardAction className="flex items-center gap-2">
              {runs.length > 0 && <FilterSelect value={result} onValueChange={(v) => { setResult(v); setShownCount(PAGE) }} all={tr("全部结果")} label={tr("结果")}
                options={(["ok", "failed", "skipped"] as Result[]).map((r) => ({ value: r, label: RESULT_LABEL[r] }))} />}
              <Button variant="outline" onClick={run} aria-label={tr("立即运行")} className="max-sm:size-8 max-sm:p-0"><Play className="sm:hidden" /><Play data-icon="inline-start" className="max-sm:hidden" /><span className="max-sm:hidden">{tr("立即运行")}</span></Button>
            </CardAction>
          </CardHeader>
          <CardContent className="px-0">
            {runs.length === 0 ? <p className="px-5 text-muted-foreground">{tr("到了触发时间会自动运行；想先看看效果，点「立即运行」。")}</p>
              : listed.length === 0 ? <p className="px-5 text-muted-foreground">{tr("{0}没有「{1}」的运行。", [rangeLabel, RESULT_LABEL[result as Result]])}</p> : <>
              {/* The table runs to the card's edges, its rows inset 20 like the card's head, so
                  the first column doesn't sit pinned to the card's left line. */}
              <Table className="[&_td]:py-3 [&_td]:text-foreground [&_th]:h-9 [&_tr>*:first-child]:pl-5 [&_tr>*:last-child]:pr-5 [&_thead_tr]:border-t">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-20">{tr("结果")}</TableHead>
                    <TableHead>{tr("触发")}</TableHead>
                    <TableHead className="w-32">{tr("时间")}</TableHead>
                    <TableHead className="w-8 sm:w-20"><span className="sr-only">{tr("对话")}</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {listed.slice(0, shownCount).map((r) => {
                    const t = ts[r.t]
                    const I = TRIGGER_ICON[t.trigger]
                    const badge = <StatusBadge tone={RESULT_TONE[r.result]}>{RESULT_LABEL[r.result]}</StatusBadge>
                    return (
                      <TableRow key={r.id}>
                        <TableCell>
                          {r.note ? (
                            <Tooltip>
                              <TooltipTrigger asChild><span tabIndex={0} className="cursor-default rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50">{badge}</span></TooltipTrigger>
                              <TooltipContent>{r.note}</TooltipContent>
                            </Tooltip>
                          ) : badge}
                        </TableCell>
                        <TableCell className="max-w-0">
                          <span className="flex min-w-0 items-center gap-2">
                            <I className="size-4 shrink-0 text-muted-foreground" />
                            {/* On a phone the trigger is its icon; its words stay for screen readers. */}
                            <span className="truncate max-sm:sr-only">{t.trigger === "schedule" ? tr("按时间触发") : t.trigger === "webhook" ? tr("收到 Webhook 请求") : t.rule}</span>
                          </span>
                        </TableCell>
                        <TableCell className="truncate text-muted-foreground! tabular-nums" title={r.took === "—" ? undefined : tr("用时 {0}", [r.took])}>{r.at}</TableCell>
                        <TableCell className="text-right">
                          {r.result === "skipped" ? <span className="text-muted-foreground">—</span> : (
                            <Button variant="link" size="sm" className="h-auto px-0 max-sm:size-6" asChild>
                              <a href="#activity" aria-label={tr("查看对话")}><span className="max-sm:hidden">{tr("查看对话")}</span><ArrowUpRight className="sm:hidden" /></a>
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
              {listed.length > shownCount && (
                <Button variant="ghost" className="mx-5 mt-2 w-[calc(100%-2.5rem)] text-muted-foreground" onClick={() => setShownCount((n) => n + PAGE)}>
                  {tr("再显示 {0} 条", [Math.min(PAGE, listed.length - shownCount)])}
                </Button>
              )}
            </>}
          </CardContent>
        </Card>
      </DetailGrid>
      )}

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr("删除这条自动化？")}</AlertDialogTitle>
            <AlertDialogDescription>{tr("「{0}」会被删除，它建过的 webhook 会一起撤掉。这一步不能撤销。", [a.name])}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("留着")}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={onCancel}>{tr("删除")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
