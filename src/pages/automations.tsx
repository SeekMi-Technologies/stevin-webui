import { MenuSelect } from "@/components/menu-select"
import { ButtonGroup } from "@/components/ui/button-group"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { useDemo } from "@/demo"
import { FillerRows, ListTable, NameCell, RowMenu, TablePager, usePaged } from "@/components/page-table"
import { useEffect, useState } from "react"
import { Calendar, Clock, Ellipsis, GitBranch, Pencil, Play, Plus, Table2, Webhook, Zap } from "lucide-react"
import { toast } from "sonner"

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"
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

// What an automation's form holds: its name and goal, the trigger, and for a schedule the
// frequency, days (1–7 as strings, the ToggleGroup's values) or date and the time; for the
// other triggers the rule is written out (the table and event, the repository event) or, for
// a webhook, generated.
type Draft = { name: string; goal: string; trigger: TriggerKind; freq: Freq; days: string[]; date: string; hour: string; minute: string; rule: string; model: string; limit: string }

const blank: Draft = { name: "", goal: "", trigger: "schedule", freq: "weekly", days: ["1"], date: "1", hour: "09", minute: "00", rule: "", model: "default", limit: "5/10m" }

function draftOf(a: Automation): Draft {
  const w = a.when
  const when = w ? { freq: w.freq, days: w.days.map(String), date: String(w.date), hour: w.time.slice(0, 2), minute: w.time.slice(3, 5) } : {}
  return { ...blank, ...when, name: a.name, goal: a.goal, trigger: a.trigger, rule: a.trigger === "schedule" ? "" : a.rule, model: a.model ?? "default", limit: a.limit ?? "5/10m" }
}

const whenOf = (d: Draft): Schedule => ({ freq: d.freq, days: d.days.map(Number).sort(), date: Number(d.date), time: `${d.hour}:${d.minute}` })

function ruleOf(d: Draft) {
  if (d.trigger === "webhook") return d.rule.startsWith("POST") ? d.rule : "POST /hooks/c41d…"
  return d.trigger === "schedule" ? "" : d.rule.trim()
}

const RULE_HINT: Record<Exclude<TriggerKind, "schedule">, { label: string; placeholder: string }> = {
  base: { label: tr("表格和事件"), placeholder: tr("「销售线索」新增记录") },
  github: { label: tr("仓库事件"), placeholder: tr("main 分支 PR 合并") },
  webhook: { label: tr("接收地址"), placeholder: tr("保存后生成") },
}

// The trigger's fields, the same in 新建自动化 and on an automation's page in edit mode.
function TriggerFields({ d, set, id }: { d: Draft; set: (p: Partial<Draft>) => void; id: string }) {
  return (
    <FieldGroup>
      <Field>
        <FieldLabel>{tr("触发方式")}</FieldLabel>
        <MenuSelect value={d.trigger} onValueChange={(v) => set({ trigger: v as TriggerKind })} label={tr("触发方式")} className="w-full" options={[
          { value: "schedule", label: tr("按时间"), icon: <Calendar /> },
          { value: "base", label: tr("多维表格"), icon: <Table2 /> },
          { value: "github", label: "GitHub", icon: <GitBranch /> },
          { value: "webhook", label: "Webhook", icon: <Webhook /> },
        ]} />
      </Field>
      {d.trigger === "schedule" ? <>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel>{tr("频率")}</FieldLabel>
            <MenuSelect value={d.freq} onValueChange={(v) => set({ freq: v as Freq })} label={tr("频率")} className="w-full" options={[
              { value: "daily", label: tr("每天") }, { value: "weekdays", label: tr("工作日") }, { value: "weekly", label: tr("每周") }, { value: "monthly", label: tr("每月") },
            ]} />
          </Field>
          <Field>
            <FieldLabel id={`${id}-time`}>{tr("时间")}</FieldLabel>
            {/* shadcn has no time picker: the hour and the minute are two MenuSelects joined in a
                ButtonGroup (not the browser's own time input, whose picker is the browser's). */}
            <ButtonGroup aria-labelledby={`${id}-time`} className="w-full">
              <MenuSelect value={d.hour} onValueChange={(v) => set({ hour: v })} label={tr("时")} className="flex-1 tabular-nums" contentClassName="max-h-64"
                options={Array.from({ length: 24 }, (_, h) => String(h).padStart(2, "0")).map((h) => ({ value: h, label: tr("{0} 时", [h]) }))} />
              <MenuSelect value={d.minute} onValueChange={(v) => set({ minute: v })} label={tr("分")} className="flex-1 tabular-nums" contentClassName="max-h-64"
                options={Array.from({ length: 12 }, (_, m) => String(m * 5).padStart(2, "0")).map((m) => ({ value: m, label: tr("{0} 分", [m]) }))} />
            </ButtonGroup>
          </Field>
        </div>
        {d.freq === "weekly" && (
          <Field>
            <FieldLabel>{tr("星期")}</FieldLabel>
            {/* At least one day stays on: un-pressing the last one is ignored. */}
            <ToggleGroup type="multiple" variant="outline" value={d.days} onValueChange={(v) => v.length && set({ days: v })} className="w-full">
              {DAY_LABEL.map((x, i) => <ToggleGroupItem key={i} value={String(i + 1)} className="flex-1">{x}</ToggleGroupItem>)}
            </ToggleGroup>
          </Field>
        )}
        {d.freq === "monthly" && (
          <Field>
            <FieldLabel>{tr("日期")}</FieldLabel>
            <MenuSelect value={d.date} onValueChange={(v) => set({ date: v })} label={tr("日期")} className="w-full" contentClassName="max-h-64"
              options={Array.from({ length: 28 }, (_, i) => ({ value: String(i + 1), label: tr("每月 {0} 日", [i + 1]) }))} />
          </Field>
        )}
        <FieldDescription>{tr("{0} · 按工作区时区（Asia/Shanghai）。", [scheduleText(whenOf(d))])}</FieldDescription>
      </> : (
        <Field>
          <FieldLabel htmlFor={`${id}-rule`}>{RULE_HINT[d.trigger].label}</FieldLabel>
          <Input id={`${id}-rule`} value={d.trigger === "webhook" && !d.rule.startsWith("POST") ? "" : d.rule} readOnly={d.trigger === "webhook"}
            placeholder={RULE_HINT[d.trigger].placeholder} onChange={(e) => set({ rule: e.target.value })} className={d.trigger === "webhook" ? "font-mono" : undefined} />
          {d.trigger === "webhook" && <FieldDescription>{tr("向这个地址发 POST 请求就会触发；地址由 Stevin 生成，可以在 ⋯ 里轮换密钥。")}</FieldDescription>}
        </Field>
      )}
    </FieldGroup>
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
  const [creating, setCreating] = useState(false)
  const [draft, setDraft] = useState<Draft>(blank)
  const set = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }))
  useEffect(() => {
    const on = () => { setDraft(blank); setCreating(true) }
    window.addEventListener("hl:new-automation", on)
    return () => window.removeEventListener("hl:new-automation", on)
  }, [])
  const toggle = (id: number, on: boolean) => setItems((all) => all.map((a) => (a.id === id ? { ...a, enabled: on } : a)))
  const paged = usePaged(items)
  const shown = sub ? items.find((a) => String(a.id) === sub) : undefined
  // A save writes into the automation itself (the shell's breadcrumb and ⌘K read the same list).
  const save = (a: Automation, patch: Partial<Automation>) => { Object.assign(a, patch); setItems((all) => [...all]); announceSaved() }
  const create = () => {
    if (!draft.name.trim() || !draft.goal.trim()) return
    const a: Automation = { id: Math.max(0, ...items.map((x) => x.id)) + 1, name: draft.name.trim(), goal: draft.goal.trim(), trigger: draft.trigger, rule: ruleOf(draft), when: draft.trigger === "schedule" ? whenOf(draft) : undefined, enabled: true, last: tr("还没运行"), lastOk: true, runs7d: 0, owner: tr("陈思远"), model: draft.model, limit: draft.limit }
    seed.unshift(a)
    setItems((all) => [a, ...all])
    setCreating(false)
    toast(tr("自动化已创建"), { description: a.name })
  }
  if (shown) return <AutomationDetail key={shown.id} a={shown} onToggle={(on) => toggle(shown.id, on)} onSave={(p) => save(shown, p)} onCancel={() => { setItems((all) => all.filter((x) => x.id !== shown.id)); location.hash = "automations"; toast(tr("已取消这条自动化")) }} />

  const createDialog = (
    <Dialog open={creating} onOpenChange={setCreating}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{tr("新建自动化")}</DialogTitle>
          <DialogDescription>{tr("到点或收到事件时，Stevin 会按你写的去做。")}</DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="n-name">{tr("名称")}</FieldLabel>
            <Input id="n-name" value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder={tr("例如：每周一提醒填 OKR")} />
          </Field>
          <Field>
            <FieldLabel htmlFor="n-goal">{tr("做什么")}</FieldLabel>
            <Textarea id="n-goal" value={draft.goal} onChange={(e) => set({ goal: e.target.value })} placeholder={tr("在「全员群」提醒大家更新本周 OKR 进度…")} />
          </Field>
          <TriggerFields d={draft} set={set} id="n" />
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => setCreating(false)}>{tr("取消")}</Button>
          <Button onClick={create} disabled={!draft.name.trim() || !draft.goal.trim()}>{tr("创建")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )

  if (items.length === 0) return (
    <>
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon"><Zap /></EmptyMedia>
          <EmptyTitle>{tr("还没有自动化")}</EmptyTitle>
          <EmptyDescription>{tr("让 Stevin 到点、或者收到事件时自己去做一件事，比如每周五写周报草稿、新线索进来时分配给销售。")}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent><Button size="sm" onClick={() => setCreating(true)}><Plus data-icon="inline-start" />{tr("新建自动化")}</Button></EmptyContent>
      </Empty>
      {createDialog}
    </>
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

      {createDialog}
    </div>
  )
}

// An automation's own page (#automations/41), as the console's: its trigger's tile, name and
// state, what it does, its month at a glance and its run history; the trigger and the details
// at the side. Edit, Run now and the rest sit in the head.
function AutomationDetail({ a, onToggle, onSave, onCancel }: { a: Automation; onToggle: (on: boolean) => void; onSave: (p: Partial<Automation>) => void; onCancel: () => void }) {
  const [confirm, setConfirm] = useState(false)
  const [edit, setEdit] = useState<Draft | null>(null)
  const [tried, setTried] = useState(false)
  const set = (p: Partial<Draft>) => setEdit((d) => d && { ...d, ...p })
  const Icon = TRIGGER_ICON[edit?.trigger ?? a.trigger]
  const startEdit = () => { setEdit(draftOf(a)); setTried(false) }
  const saveEdit = () => {
    if (!edit) return
    setTried(true)
    if (!edit.name.trim() || !edit.goal.trim() || (edit.trigger !== "schedule" && edit.trigger !== "webhook" && !edit.rule.trim())) return
    onSave({ name: edit.name.trim(), goal: edit.goal.trim(), trigger: edit.trigger, rule: ruleOf(edit), when: edit.trigger === "schedule" ? whenOf(edit) : undefined, model: edit.model, limit: edit.limit })
    setEdit(null)
    toast(tr("已保存"), { description: edit.name.trim() })
  }
  const at = a.when?.time ?? "14:12"
  const runs = [tr("今天"), tr("昨天"), tr("10月23日"), tr("10月22日"), tr("10月21日"), tr("10月20日")].map((d, i) => ({
    at: `${d} ${at}`,
    ok: !(i === 1 && !a.lastOk),
    what: i === 1 && !a.lastOk ? tr("写入「发布说明 - 草稿」时没有权限") : a.goal.replace(/。$/, ""),
    took: tr("{0} 秒", [12 + ((a.id * 7 + i * 13) % 40)]),
  }))
  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media={<Icon />}
        title={a.name}
        editTitle={edit ? { value: edit.name, onChange: (v) => set({ name: v }), label: tr("名称"), invalid: tried && !edit.name.trim() } : undefined}
        badge={a.enabled ? <StatusBadge tone="ok">{tr("已启用")}</StatusBadge> : <StatusBadge tone="idle">{tr("已停用")}</StatusBadge>}
        meta={<><span>{TRIGGER_LABEL[a.trigger]} · {ruleText(a)}</span><span>{tr("{0} 创建于 10月{1}日", [a.owner, a.id - 20])}</span></>}
        actions={edit ? <EditActions onCancel={() => setEdit(null)} onSave={saveEdit} /> : <>
          <Button variant="outline" size="sm" onClick={startEdit}><Pencil data-icon="inline-start" />{tr("编辑")}</Button>
          <Button size="sm" onClick={() => toast(tr("已开始运行：{0}", [a.name]))}><Play data-icon="inline-start" />{tr("立即运行")}</Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={tr("更多操作")}><Ellipsis /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-40">
              <DropdownMenuItem onSelect={() => onToggle(!a.enabled)}>{a.enabled ? tr("停用") : tr("启用")}</DropdownMenuItem>
              {a.trigger === "webhook" && <DropdownMenuItem>{tr("轮换密钥")}</DropdownMenuItem>}
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setConfirm(true)}>{tr("取消这条自动化")}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </>}
      />

      {/* Edit mode: what it does and the trigger become fields in the main column, the model
          and the rate limit in the details card; the run history steps aside until saved. */}
      {edit ? (
        <DetailGrid aside={
          <Card>
            <CardHeader><CardTitle>{tr("详情")}</CardTitle></CardHeader>
            <CardContent>
              <FieldGroup>
                <Field>
                  <FieldLabel>{tr("模型")}</FieldLabel>
                  <MenuSelect value={edit.model} onValueChange={(v) => set({ model: v })} label={tr("模型")} className="w-full" options={MODELS} />
                </Field>
                <Field>
                  <FieldLabel>{tr("频率上限")}</FieldLabel>
                  <MenuSelect value={edit.limit} onValueChange={(v) => set({ limit: v })} label={tr("频率上限")} className="w-full" options={LIMITS} />
                  <FieldDescription>{tr("超过上限的触发会被跳过，并记在运行历史里。")}</FieldDescription>
                </Field>
              </FieldGroup>
            </CardContent>
          </Card>
        }>
          {tried && !edit.name.trim() && <FieldError>{tr("名称不能为空。")}</FieldError>}
          <Card>
            <CardHeader><CardTitle>{tr("做什么")}</CardTitle><CardDescription>{tr("用平常说话的方式写，Stevin 每次触发时照着做。")}</CardDescription></CardHeader>
            <CardContent>
              <Field data-invalid={tried && !edit.goal.trim() || undefined}>
                <Textarea value={edit.goal} onChange={(e) => set({ goal: e.target.value })} aria-label={tr("做什么")} aria-invalid={tried && !edit.goal.trim() || undefined} className="min-h-28" />
                {tried && !edit.goal.trim() && <FieldError>{tr("写一下它要做什么。")}</FieldError>}
              </Field>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>{tr("触发")}</CardTitle></CardHeader>
            <CardContent><TriggerFields d={edit} set={set} id="e" /></CardContent>
          </Card>
        </DetailGrid>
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
          <CardHeader><CardTitle>{tr("运行历史")}</CardTitle><CardAction className="flex h-5.5 items-center"><span className="text-xs text-muted-foreground">{tr("最近 {0} 次", [runs.length])}</span></CardAction></CardHeader>
          <CardContent>
            <CompactTable>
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
            </CompactTable>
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
