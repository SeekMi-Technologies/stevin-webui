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
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"
import { StatusBadge } from "@/components/status"
import { DetailGrid, DetailHead, FactsCard, openDetail } from "@/components/detail"
import { CompactTable } from "@/components/page-table"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { automations as seed, type Automation } from "@/data"

const TRIGGER_ICON = { 按时间: Clock, 多维表格: Table2, GitHub: GitBranch, Webhook: Webhook }
const DAYS = ["一", "二", "三", "四", "五", "六", "日"]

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
  useEffect(() => {
    const on = () => setCreating(true)
    window.addEventListener("hl:new-automation", on)
    return () => window.removeEventListener("hl:new-automation", on)
  }, [])
  const toggle = (id: number, on: boolean) => setItems((all) => all.map((a) => (a.id === id ? { ...a, enabled: on } : a)))
  const paged = usePaged(items)
  const shown = sub ? items.find((a) => String(a.id) === sub) : undefined
  if (shown) return <AutomationDetail a={shown} onToggle={(on) => toggle(shown.id, on)} onCancel={() => { setItems((all) => all.filter((x) => x.id !== shown.id)); location.hash = "automations"; toast("已取消这条自动化") }} />

  const createDialog = (
    <Dialog open={creating} onOpenChange={setCreating}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>新建自动化</DialogTitle>
          <DialogDescription>到点或收到事件时，Stevin 会按你写的去做。</DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="n-name">名称</FieldLabel>
            <Input id="n-name" placeholder="例如：每周一提醒填 OKR" />
          </Field>
          <Field>
            <FieldLabel htmlFor="n-goal">做什么</FieldLabel>
            <Textarea id="n-goal" placeholder="在「全员群」提醒大家更新本周 OKR 进度…" />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field>
              <FieldLabel>触发方式</FieldLabel>
              <Select defaultValue="schedule">
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="schedule"><Calendar />按时间</SelectItem>
                  <SelectItem value="base"><Table2 />多维表格</SelectItem>
                  <SelectItem value="github"><GitBranch />GitHub</SelectItem>
                  <SelectItem value="webhook"><Webhook />Webhook</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel id="n-time">时间</FieldLabel>
              {/* shadcn has no time picker: the hour and the minute are two Selects joined in a
                  ButtonGroup (not the browser's own time input, whose picker is the browser's). */}
              <ButtonGroup aria-labelledby="n-time" className="w-full">
                <Select defaultValue="09">
                  <SelectTrigger className="flex-1 tabular-nums" aria-label="时"><SelectValue /></SelectTrigger>
                  <SelectContent className="max-h-64">
                    {Array.from({ length: 24 }, (_, h) => String(h).padStart(2, "0")).map((h) => <SelectItem key={h} value={h} className="tabular-nums">{h} 时</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select defaultValue="00">
                  <SelectTrigger className="flex-1 tabular-nums" aria-label="分"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {["00", "15", "30", "45"].map((m) => <SelectItem key={m} value={m} className="tabular-nums">{m} 分</SelectItem>)}
                  </SelectContent>
                </Select>
              </ButtonGroup>
            </Field>
          </div>
          <Field>
            <FieldLabel>重复</FieldLabel>
            <ToggleGroup type="multiple" variant="outline" defaultValue={["一"]} className="w-full">
              {DAYS.map((d) => <ToggleGroupItem key={d} value={d} className="flex-1">{d}</ToggleGroupItem>)}
            </ToggleGroup>
            <FieldDescription>按工作区时区（Asia/Shanghai）。</FieldDescription>
          </Field>
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => setCreating(false)}>取消</Button>
          <Button onClick={() => { setCreating(false); toast("自动化已创建") }}>创建</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )

  if (items.length === 0) return (
    <>
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon"><Zap /></EmptyMedia>
          <EmptyTitle>还没有自动化</EmptyTitle>
          <EmptyDescription>让 Stevin 到点、或者收到事件时自己去做一件事，比如每周五写周报草稿、新线索进来时分配给销售。</EmptyDescription>
        </EmptyHeader>
        <EmptyContent><Button size="sm" onClick={() => setCreating(true)}><Plus data-icon="inline-start" />新建自动化</Button></EmptyContent>
      </Empty>
      {createDialog}
    </>
  )

  return (
    <div className="flex flex-col gap-4">
      <ListTable>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>名称</TableHead>
            <TableHead className="hidden w-32 md:table-cell">近 30 天</TableHead>
            <TableHead className="hidden w-36 sm:table-cell">上次触发</TableHead>
            <TableHead className="w-12" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {paged.rows.map((a) => {
            const Icon = TRIGGER_ICON[a.trigger]
            return (
              <TableRow key={a.id} className="cursor-pointer" onClick={() => openDetail("automations", a.id)}>
                <TableCell className="max-w-0"><NameCell icon={<Icon />} title={a.name} sub={`${a.trigger} · ${a.rule}${a.enabled ? "" : " · 已停用"}`} /></TableCell>
                <TableCell className="hidden md:table-cell"><Spark seed={a.id} runs={a.runs7d} ok={a.lastOk} /></TableCell>
                <TableCell className="hidden sm:table-cell text-muted-foreground! tabular-nums">{a.last}</TableCell>
                <TableCell>
                  <RowMenu items={[
                    { label: "查看详情", onSelect: () => openDetail("automations", a.id) },
                    { label: "立即运行", onSelect: () => toast(`已开始运行：${a.name}`) },
                    { label: a.enabled ? "停用" : "启用", onSelect: () => toggle(a.id, !a.enabled) },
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
function AutomationDetail({ a, onToggle, onCancel }: { a: Automation; onToggle: (on: boolean) => void; onCancel: () => void }) {
  const Icon = TRIGGER_ICON[a.trigger]
  const [confirm, setConfirm] = useState(false)
  const at = a.rule.match(/\d\d:\d\d/)?.[0] ?? "14:12"
  const runs = ["今天", "昨天", "10月23日", "10月22日", "10月21日", "10月20日"].map((d, i) => ({
    at: `${d} ${at}`,
    ok: !(i === 1 && !a.lastOk),
    what: i === 1 && !a.lastOk ? "写入「发布说明 - 草稿」时没有权限" : a.goal.replace(/。$/, ""),
    took: `${12 + ((a.id * 7 + i * 13) % 40)} 秒`,
  }))
  return (
    <div className="flex flex-col gap-8">
      <DetailHead
        media={<Icon />}
        title={a.name}
        badge={a.enabled ? <StatusBadge tone="ok">已启用</StatusBadge> : <StatusBadge tone="idle">已停用</StatusBadge>}
        meta={<><span>{a.trigger} · {a.rule}</span><span>{a.owner} 创建于 10月{a.id - 20}日</span></>}
        actions={<>
          <Button variant="outline" size="sm"><Pencil data-icon="inline-start" />编辑</Button>
          <Button size="sm" onClick={() => toast(`已开始运行：${a.name}`)}><Play data-icon="inline-start" />立即运行</Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label="更多操作"><Ellipsis /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-40">
              <DropdownMenuItem onSelect={() => onToggle(!a.enabled)}>{a.enabled ? "停用" : "启用"}</DropdownMenuItem>
              {a.trigger === "Webhook" && <DropdownMenuItem>轮换密钥</DropdownMenuItem>}
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setConfirm(true)}>取消这条自动化</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </>}
      />

      <DetailGrid aside={<>
        <FactsCard title="触发" rows={[
          ["触发 1", `${a.trigger} · ${a.rule}`],
          ["上次触发", `${a.last}${a.lastOk ? "" : " · 失败"}`],
        ]} />
        <FactsCard title="详情" rows={[
          ["模型", "默认（gpt-5.1）"],
          ["频率上限", "10 分钟内最多 5 次"],
          ["创建人", a.owner],
          ["创建于", `10月${a.id - 20}日`],
        ]} />
      </>}>
        <Card>
          <CardHeader><CardTitle>做什么</CardTitle></CardHeader>
          <CardContent className="whitespace-pre-line text-text-secondary">{a.goal}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>运行情况</CardTitle>
            <CardDescription>近 30 天 · {a.runs7d} 次 / 7 天</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex h-12 items-end gap-1" aria-hidden="true">
              {Array.from({ length: 30 }, (_, i) => {
                const ran = (a.id * 31 + i * 17) % 7 < Math.min(6, a.runs7d)
                const failed = ran && i === 29 && !a.lastOk
                return <span key={i} className={cn("flex-1 rounded-xs", !ran ? "h-1 bg-border" : failed ? "h-full bg-danger" : "bg-success")} style={ran && !failed ? { height: `${45 + ((a.id + i * 7) % 6) * 11}%` } : undefined} />
              })}
            </div>
            <div className="mt-2 flex justify-between text-xs text-muted-foreground tabular-nums"><span>30 天前</span><span>今天</span></div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>运行历史</CardTitle><CardAction><span className="text-xs text-muted-foreground">最近 {runs.length} 次</span></CardAction></CardHeader>
          <CardContent>
            <CompactTable>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>时间</TableHead>
                  <TableHead>结果</TableHead>
                  <TableHead className="hidden w-full sm:table-cell">做了什么</TableHead>
                  <TableHead className="text-right">用时</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {runs.map((r) => (
                  <TableRow key={r.at}>
                    <TableCell className="font-mono text-xs tabular-nums">{r.at}</TableCell>
                    <TableCell><StatusBadge tone={r.ok ? "ok" : "bad"}>{r.ok ? "完成" : "失败"}</StatusBadge></TableCell>
                    <TableCell className="hidden max-w-0 truncate text-text-secondary! sm:table-cell">{r.what}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.took}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </CompactTable>
          </CardContent>
        </Card>
      </DetailGrid>

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>取消这条自动化？</AlertDialogTitle>
            <AlertDialogDescription>「{a.name}」会被删除，它建过的 webhook 会一起撤掉。这一步不能撤销。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>留着</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={onCancel}>取消自动化</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
