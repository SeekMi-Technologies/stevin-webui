import { MenuSelect } from "@/components/menu-select"
import { ButtonGroup } from "@/components/ui/button-group"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { useDemo } from "@/demo"
import { FillerRows, ListTable, NameCell, RowMenu, TablePager, usePaged } from "@/components/page-table"
import { useEffect, useState } from "react"
import { Calendar, ChevronDown, Clock, Ellipsis, GitBranch, Pencil, Play, Plus, SlidersHorizontal, Sparkles, Table2, Trash2, Webhook, Zap } from "lucide-react"
import type React from "react"
import { toast } from "sonner"

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { InputGroup, InputGroupAddon, InputGroupTextarea } from "@/components/ui/input-group"
import { Item, ItemActions, ItemContent, ItemMedia } from "@/components/ui/item"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { StatusBadge } from "@/components/status"
import { announceSaved, DetailGrid, DetailHead, EditActions, FactsCard, openDetail } from "@/components/detail"
import { CompactTable } from "@/components/page-table"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { automations as seed, DAY_LABEL, ruleText, scheduleText, TRIGGER_LABEL, type Automation, type Freq, type Schedule, type TriggerKind } from "@/data"
import { tr } from "@/i18n"

const TRIGGER_ICON: Record<TriggerKind, typeof Clock> = { schedule: Clock, base: Table2, github: GitBranch, webhook: Webhook }
const MODELS = [{ value: "default", label: tr("默认（gpt-5.1）") }, { value: "gpt-5.1", label: "gpt-5.1" }, { value: "gpt-5.1-mini", label: "gpt-5.1-mini" }]
const LIMITS = [{ value: "none", label: tr("不限") }, { value: "5/10m", label: tr("10 分钟内最多 5 次") }, { value: "20/1h", label: tr("1 小时内最多 20 次") }]
const label = (opts: { value: string; label: string }[], v: string) => opts.find((o) => o.value === v)?.label ?? v

// What an automation's form holds: its name and goal, whether it starts on, the trigger (none
// yet on a new one), and for a schedule the frequency, days (1–7 as strings, the ToggleGroup's
// values) or date and the time; for the other triggers the rule is written out (the table and
// event, the repository event) or, for a webhook, generated.
type Draft = { name: string; goal: string; enabled: boolean; trigger: TriggerKind | null; freq: Freq; days: string[]; date: string; hour: string; minute: string; rule: string; model: string; limit: string }

const blank: Draft = { name: "", goal: "", enabled: true, trigger: null, freq: "weekly", days: ["1"], date: "1", hour: "09", minute: "00", rule: "", model: "default", limit: "5/10m" }

function draftOf(a: Automation): Draft {
  const w = a.when
  const when = w ? { freq: w.freq, days: w.days.map(String), date: String(w.date), hour: w.time.slice(0, 2), minute: w.time.slice(3, 5) } : {}
  return { ...blank, ...when, name: a.name, goal: a.goal, enabled: a.enabled, trigger: a.trigger, rule: a.trigger === "schedule" ? "" : a.rule, model: a.model ?? "default", limit: a.limit ?? "5/10m" }
}

const whenOf = (d: Draft): Schedule => ({ freq: d.freq, days: d.days.map(Number).sort(), date: Number(d.date), time: `${d.hour}:${d.minute}` })

function ruleOf(d: Draft) {
  if (d.trigger === "webhook") return d.rule.startsWith("POST") ? d.rule : "POST /hooks/c41d…"
  return d.trigger === "schedule" ? "" : d.rule.trim()
}

// What still keeps 创建 / 保存 off, said beside it: the first thing missing, top to bottom.
const MISSING = {
  create: { name: tr("写个名称才能创建。"), goal: tr("写一下它做什么才能创建。"), trigger: tr("添加一个触发条件才能创建。"), rule: tr("把触发条件填完才能创建。") },
  save: { name: tr("写个名称才能保存。"), goal: tr("写一下它做什么才能保存。"), trigger: tr("添加一个触发条件才能保存。"), rule: tr("把触发条件填完才能保存。") },
}
function missingOf(d: Draft, verb: keyof typeof MISSING) {
  const m = MISSING[verb]
  return !d.name.trim() ? m.name : !d.goal.trim() ? m.goal : !d.trigger ? m.trigger
    : d.trigger !== "schedule" && d.trigger !== "webhook" && !d.rule.trim() ? m.rule : undefined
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

// A numbered step's label (① 做什么, ② 什么时候运行).
function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <h3 className="flex items-center gap-2.5 text-sm text-muted-foreground">
      <Badge variant="secondary" className="size-6 rounded-full p-0 tabular-nums">{n}</Badge>{children}
    </h3>
  )
}

// The trigger as one sentence (每周 [一][三] 的 [09 时]:[00 分]), each part a small menu or
// field; the bin at the right removes it, and 添加触发条件 brings back the choice of kind.
function TriggerRow({ d, set }: { d: Draft; set: (p: Partial<Draft>) => void }) {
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
    <Item variant="outline" className="flex-nowrap items-start rounded-xl p-4">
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
                {DAY_LABEL.map((x, i) => <ToggleGroupItem key={i} value={String(i + 1)} className="w-8">{x}</ToggleGroupItem>)}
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
            <Button variant="ghost" size="icon-sm" aria-label={tr("移除触发条件")} onClick={() => set({ trigger: null })}><Trash2 /></Button>
          </TooltipTrigger>
          <TooltipContent>{tr("移除触发条件")}</TooltipContent>
        </Tooltip>
      </ItemActions>
    </Item>
  )
}

// The form of 新建自动化 and of an automation's page in edit mode, one column: ① what it does
// (the model at the foot of the box, as in a chat composer), ② when it runs (添加触发条件, then
// the trigger as a sentence), then 设置 folded, its summary beside it. The head (the name, the
// switch, 取消 and 创建 / 保存) is the page's.
function AutomationForm({ d, set, strict, missing }: { d: Draft; set: (p: Partial<Draft>) => void; strict?: boolean; missing?: string }) {
  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <Step n={1}>{tr("做什么")}</Step>
        <InputGroup className="rounded-xl bg-popover dark:bg-input/30">
          <InputGroupTextarea value={d.goal} onChange={(e) => set({ goal: e.target.value })} aria-label={tr("做什么")} aria-invalid={strict && !d.goal.trim() || undefined}
            placeholder={tr("用平常说话的方式写，比如：每周五下午汇总各项目进展，写成周报草稿发给我审阅。")} className="min-h-28 px-4 pt-3.5 text-sm md:text-sm" />
          <InputGroupAddon align="block-end" className="px-3 pb-3">
            <MenuSelect size="sm" value={d.model} onValueChange={(v) => set({ model: v })} label={tr("模型")} options={MODELS.map((m) => ({ ...m, icon: <Sparkles /> }))}
              className="border-transparent bg-transparent shadow-none hover:bg-accent" />
          </InputGroupAddon>
        </InputGroup>
      </section>
      <section className="flex flex-col gap-3">
        <Step n={2}>{tr("什么时候运行")}</Step>
        {d.trigger ? <TriggerRow d={d} set={set} /> : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="h-12 w-full justify-start gap-2.5 rounded-xl bg-popover px-4 font-normal text-muted-foreground data-[state=open]:bg-accent">
                <Plus data-icon="inline-start" />{tr("添加触发条件")}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-(--radix-dropdown-menu-trigger-width) max-w-sm">
              {KINDS.map((k) => (
                <DropdownMenuItem key={k.value} onSelect={() => set({ trigger: k.value, rule: "" })} className="items-start gap-2.5 py-2">
                  <k.icon className="mt-0.5" />
                  <span className="flex flex-col gap-0.5"><span>{k.label}</span><span className="text-xs text-muted-foreground">{k.hint}</span></span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </section>
      <Collapsible>
        <CollapsibleTrigger asChild>
          <Button variant="ghost" className="group/set -ml-2.5 w-fit gap-2 px-2.5 font-normal">
            <SlidersHorizontal data-icon="inline-start" />
            <span>{tr("设置")}</span>
            <span className="text-muted-foreground">{tr("频率上限：{0}", [label(LIMITS, d.limit)])}</span>
            <ChevronDown className="text-muted-foreground transition-transform group-data-[state=closed]/set:-rotate-90" />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <Card className="mt-3">
            <CardContent>
              <Field orientation="responsive">
                <FieldContent>
                  <FieldLabel>{tr("频率上限")}</FieldLabel>
                  <FieldDescription>{tr("超过上限的触发会被跳过，并记在运行历史里。")}</FieldDescription>
                </FieldContent>
                <MenuSelect value={d.limit} onValueChange={(v) => set({ limit: v })} label={tr("频率上限")} className="w-full sm:w-60" options={LIMITS} />
              </Field>
            </CardContent>
          </Card>
        </CollapsibleContent>
      </Collapsible>
      {/* On a phone the head has no room for the reason beside 创建 / 保存: it is said here. */}
      {missing && <p className="text-xs text-muted-foreground sm:hidden">{missing}</p>}
    </div>
  )
}

// The last 30 days as a sparkline: one bar a day, green when the day's runs went through, red
// on a failed day (illustrative data, derived from the automation's id).
function Spark({ seed, runs, ok }: { seed: number; runs: number; ok: boolean }) {
  const days = Array.from({ length: 30 }, (_, i) => ((seed * 31 + i * 17) % 7 < Math.min(6, runs) ? 1 : 0))
  return (
    <svg viewBox="0 0 90 18" className="h-[18px] w-[90px]" aria-hidden="true">
      {days.map((d, i) => d ? <rect key={i} x={i * 3} y={4} width={2} height={14} rx={1} className={i === 29 && !ok ? "fill-danger" : "fill-success"} /> : <rect key={i} x={i * 3} y={16} width={2} height={2} rx={1} className="fill-border" />)}
    </svg>
  )
}

export function AutomationsPage({ sub }: { sub?: string }) {
  const { fresh } = useDemo()
  const [items, setItems] = useState(fresh ? [] : seed)
  useEffect(() => {
    const on = () => { location.hash = "automations/new" }
    window.addEventListener("hl:new-automation", on)
    return () => window.removeEventListener("hl:new-automation", on)
  }, [])
  const toggle = (id: number, on: boolean) => setItems((all) => all.map((a) => (a.id === id ? { ...a, enabled: on } : a)))
  const paged = usePaged(items)
  const shown = sub ? items.find((a) => String(a.id) === sub) : undefined
  // A save writes into the automation itself (the shell's breadcrumb and ⌘K read the same list).
  const save = (a: Automation, patch: Partial<Automation>) => { Object.assign(a, patch); setItems((all) => [...all]); announceSaved() }
  const create = (d: Draft) => {
    const a: Automation = { id: Math.max(0, ...items.map((x) => x.id), ...seed.map((x) => x.id)) + 1, name: d.name.trim(), goal: d.goal.trim(), trigger: d.trigger!, rule: ruleOf(d), when: d.trigger === "schedule" ? whenOf(d) : undefined, enabled: d.enabled, last: tr("还没运行"), lastOk: true, runs7d: 0, owner: tr("陈思远"), model: d.model, limit: d.limit }
    seed.unshift(a)
    setItems((all) => [a, ...all])
    location.hash = `automations/${a.id}`
    toast(tr("自动化已创建"), { description: a.name })
  }
  if (sub === "new") return <NewAutomation onCreate={create} />
  if (shown) return <AutomationDetail key={shown.id} a={shown} onToggle={(on) => toggle(shown.id, on)} onSave={(p) => save(shown, p)} onCancel={() => { setItems((all) => all.filter((x) => x.id !== shown.id)); location.hash = "automations"; toast(tr("已取消这条自动化")) }} />

  if (items.length === 0) return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon"><Zap /></EmptyMedia>
          <EmptyTitle>{tr("还没有自动化")}</EmptyTitle>
          <EmptyDescription>{tr("让 Stevin 到点、或者收到事件时自己去做一件事，比如每周五写周报草稿、新线索进来时分配给销售。")}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent><Button size="sm" onClick={() => { location.hash = "automations/new" }}><Plus data-icon="inline-start" />{tr("新建自动化")}</Button></EmptyContent>
      </Empty>
  )

  return (
    <div className="flex flex-col gap-4">
      <ListTable>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>{tr("名称")}</TableHead>
            <TableHead className="hidden w-32 md:table-cell">{tr("近 30 天")}</TableHead>
            <TableHead className="hidden w-36 sm:table-cell">{tr("上次触发")}</TableHead>
            <TableHead className="w-12" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {paged.rows.map((a) => {
            const Icon = TRIGGER_ICON[a.trigger]
            return (
              <TableRow key={a.id} className="cursor-pointer" onClick={() => openDetail("automations", a.id)}>
                <TableCell className="max-w-0"><NameCell icon={<Icon />} title={a.name} sub={`${TRIGGER_LABEL[a.trigger]} · ${ruleText(a)}${a.enabled ? "" : tr(" · 已停用")}`} /></TableCell>
                <TableCell className="hidden md:table-cell"><Spark seed={a.id} runs={a.runs7d} ok={a.lastOk} /></TableCell>
                <TableCell className="hidden sm:table-cell text-muted-foreground! tabular-nums">{a.last}</TableCell>
                <TableCell>
                  <RowMenu items={[
                    { label: tr("查看详情"), onSelect: () => openDetail("automations", a.id) },
                    { label: tr("立即运行"), onSelect: () => toast(tr("已开始运行：{0}", [a.name])) },
                    { label: a.enabled ? tr("停用") : tr("启用"), onSelect: () => toggle(a.id, !a.enabled) },
                  ]} />
                </TableCell>
              </TableRow>
            )
          })}
          <FillerRows paged={paged} cols={4} />
        </TableBody>
      </ListTable>
      <TablePager paged={paged} />
    </div>
  )
}

// 新建自动化 as a page of its own (#automations/new), the same form as editing: the name is
// the head's input, the switch says whether it starts on, 取消 and 创建 at the right (创建 off,
// and the reason beside it, until the name, what it does and a trigger are there).
function NewAutomation({ onCreate }: { onCreate: (d: Draft) => void }) {
  const [d, setD] = useState<Draft>(blank)
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }))
  const missing = missingOf(d, "create")
  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        title={d.name}
        editTitle={{ value: d.name, onChange: (v) => set({ name: v }), label: tr("名称"), placeholder: tr("给它起个名字") }}
        toggle={{ checked: d.enabled, onCheckedChange: (on) => set({ enabled: on }), on: tr("创建后启用"), off: tr("创建后先不启用"), label: tr("创建后启用") }}
        actions={<EditActions saveLabel={tr("创建")} onCancel={() => { location.hash = "automations" }} onSave={() => !missing && onCreate(d)} reason={missing} />}
      />
      <AutomationForm d={d} set={set} missing={missing} />
    </div>
  )
}

// An automation's own page (#automations/41), as the console's: its trigger's tile, name and
// state, what it does, its month at a glance and its run history; the trigger and the details
// at the side. Edit, Run now and the rest sit in the head.
function AutomationDetail({ a, onToggle, onSave, onCancel }: { a: Automation; onToggle: (on: boolean) => void; onSave: (p: Partial<Automation>) => void; onCancel: () => void }) {
  const [confirm, setConfirm] = useState(false)
  const [edit, setEdit] = useState<Draft | null>(null)
  const set = (p: Partial<Draft>) => setEdit((d) => d && { ...d, ...p })
  const startEdit = () => setEdit(draftOf(a))
  const missing = edit ? missingOf(edit, "save") : undefined
  const run = () => toast(tr("已开始运行：{0}", [a.name]))
  const saveEdit = () => {
    if (!edit || missing) return
    onSave({ name: edit.name.trim(), goal: edit.goal.trim(), trigger: edit.trigger!, rule: ruleOf(edit), when: edit.trigger === "schedule" ? whenOf(edit) : undefined, model: edit.model, limit: edit.limit })
    setEdit(null)
    toast(tr("已保存"), { description: edit.name.trim() })
  }
  const at = a.when?.time ?? "14:12"
  // A new automation has not run yet: no history until 立即运行 or its trigger.
  const runs = (a.runs7d === 0 && a.last === tr("还没运行") ? [] : [tr("今天"), tr("昨天"), tr("10月23日"), tr("10月22日"), tr("10月21日"), tr("10月20日")]).map((d, i) => ({
    at: `${d} ${at}`,
    ok: !(i === 1 && !a.lastOk),
    what: i === 1 && !a.lastOk ? tr("写入「发布说明 - 草稿」时没有权限") : a.goal.replace(/。$/, ""),
    took: tr("{0} 秒", [12 + ((a.id * 7 + i * 13) % 40)]),
  }))
  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        title={a.name}
        editTitle={edit ? { value: edit.name, onChange: (v) => set({ name: v }), label: tr("名称"), invalid: !edit.name.trim() } : undefined}
        toggle={{ checked: a.enabled, onCheckedChange: onToggle, on: tr("已启用"), off: tr("已停用"), label: tr("启用或停用 {0}", [a.name]) }}
        meta={<span>{tr("{0} 创建于 10月{1}日", [a.owner, a.id - 20])}</span>}
        actions={edit ? <EditActions onCancel={() => setEdit(null)} onSave={saveEdit} reason={missing} /> : <>
          <Button variant="outline" size="sm" onClick={startEdit}><Pencil data-icon="inline-start" />{tr("编辑")}</Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={tr("更多操作")}><Ellipsis /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-40">
              <DropdownMenuItem onSelect={run}>{tr("立即运行")}</DropdownMenuItem>
              {a.trigger === "webhook" && <DropdownMenuItem>{tr("轮换密钥")}</DropdownMenuItem>}
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setConfirm(true)}>{tr("取消这条自动化")}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </>}
      />

      {/* Edit mode: the page becomes the same form as 新建自动化; the run history steps aside
          until saved. */}
      {edit ? (
        <AutomationForm d={edit} set={set} strict missing={missing} />
      ) : (
      <DetailGrid aside={<>
        <FactsCard title={tr("触发")} rows={[
          [tr("触发 1"), `${TRIGGER_LABEL[a.trigger]} · ${ruleText(a)}`],
          [tr("上次触发"), `${a.last}${a.lastOk ? "" : tr(" · 失败")}`],
        ]} />
        <FactsCard title={tr("详情")} rows={[
          [tr("模型"), label(MODELS, a.model ?? "default")],
          [tr("频率上限"), label(LIMITS, a.limit ?? "5/10m")],
          [tr("创建人"), a.owner],
          [tr("创建于"), tr("10月{0}日", [a.id - 20])],
        ]} />
      </>}>
        <Card>
          <CardHeader><CardTitle>{tr("做什么")}</CardTitle></CardHeader>
          <CardContent className="whitespace-pre-line text-text-secondary">{a.goal}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{tr("运行情况")}</CardTitle>
            <CardDescription>{tr("近 30 天 · {0} 次 / 7 天", [a.runs7d])}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex h-12 items-end gap-1" aria-hidden="true">
              {Array.from({ length: 30 }, (_, i) => {
                const ran = (a.id * 31 + i * 17) % 7 < Math.min(6, a.runs7d)
                const failed = ran && i === 29 && !a.lastOk
                return <span key={i} className={cn("flex-1 rounded-xs", !ran ? "h-1 bg-border" : failed ? "h-full bg-danger" : "bg-success")} style={ran && !failed ? { height: `${45 + ((a.id + i * 7) % 6) * 11}%` } : undefined} />
              })}
            </div>
            <div className="mt-2 flex justify-between text-xs text-muted-foreground tabular-nums"><span>{tr("30 天前")}</span><span>{tr("今天")}</span></div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{tr("运行历史")}</CardTitle>
            <CardDescription>{runs.length ? tr("最近 {0} 次", [runs.length]) : tr("还没运行过")}</CardDescription>
            <CardAction><Button variant="outline" size="sm" onClick={run}><Play data-icon="inline-start" />{tr("立即运行")}</Button></CardAction>
          </CardHeader>
          <CardContent>
            {runs.length === 0 ? <p className="text-muted-foreground">{tr("到了触发时间会自动运行；想先看看效果，点「立即运行」。")}</p> : <CompactTable>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>{tr("时间")}</TableHead>
                  <TableHead>{tr("结果")}</TableHead>
                  <TableHead className="hidden w-full sm:table-cell">{tr("做了什么")}</TableHead>
                  <TableHead className="text-right">{tr("用时")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {runs.map((r) => (
                  <TableRow key={r.at}>
                    <TableCell className="font-mono text-xs tabular-nums">{r.at}</TableCell>
                    <TableCell><StatusBadge tone={r.ok ? "ok" : "bad"}>{r.ok ? tr("完成") : tr("失败")}</StatusBadge></TableCell>
                    <TableCell className="hidden max-w-0 truncate text-text-secondary! sm:table-cell">{r.what}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.took}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </CompactTable>}
          </CardContent>
        </Card>
      </DetailGrid>
      )}

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr("取消这条自动化？")}</AlertDialogTitle>
            <AlertDialogDescription>{tr("「{0}」会被删除，它建过的 webhook 会一起撤掉。这一步不能撤销。", [a.name])}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("留着")}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={onCancel}>{tr("取消自动化")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
