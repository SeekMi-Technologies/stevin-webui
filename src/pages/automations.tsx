import { useState } from "react"
import { Calendar, Clock, GitBranch, Pencil, Plus, Table2, Webhook } from "lucide-react"
import { toast } from "sonner"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Item, ItemActions, ItemContent, ItemGroup, ItemTitle } from "@/components/ui/item"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { StatusBadge } from "@/components/status"
import { automations as seed, type Automation } from "@/data"

const TRIGGER_ICON = { 按时间: Clock, 多维表格: Table2, GitHub: GitBranch, Webhook: Webhook }
const DAYS = ["一", "二", "三", "四", "五", "六", "日"]

export function AutomationsPage() {
  const [items, setItems] = useState(seed)
  const [open, setOpen] = useState<Automation | null>(null)
  const [creating, setCreating] = useState(false)
  const toggle = (id: number, on: boolean) => setItems((all) => all.map((a) => (a.id === id ? { ...a, enabled: on } : a)))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{items.filter((a) => a.enabled).length} 条启用中 · 过去 7 天共运行 {items.reduce((n, a) => n + a.runs7d, 0)} 次</p>
        <Button onClick={() => setCreating(true)}><Plus data-icon="inline-start" />新建</Button>
      </div>
      <Card className="py-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-4">名称</TableHead>
              <TableHead>触发方式</TableHead>
              <TableHead className="hidden lg:table-cell">上次触发</TableHead>
              <TableHead className="hidden md:table-cell text-right">7 天运行</TableHead>
              <TableHead className="pr-4 text-right">启用</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((a) => {
              const Icon = TRIGGER_ICON[a.trigger]
              return (
                <TableRow key={a.id} className="cursor-pointer" onClick={() => setOpen(a)}>
                  <TableCell className="pl-4">
                    <div>{a.name}</div>
                    <div className="text-xs text-muted-foreground">{a.owner}</div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary"><Icon />{a.trigger}</Badge>
                      <span className="hidden text-muted-foreground xl:inline">{a.rule}</span>
                    </div>
                  </TableCell>
                  <TableCell className="hidden lg:table-cell"><StatusBadge tone={a.lastOk ? "ok" : "bad"}>{a.last}</StatusBadge></TableCell>
                  <TableCell className="hidden md:table-cell text-right tabular-nums">{a.runs7d}</TableCell>
                  <TableCell className="pr-4 text-right" onClick={(e) => e.stopPropagation()}>
                    <Switch checked={a.enabled} onCheckedChange={(v) => toggle(a.id, v)} aria-label={`启用 ${a.name}`} />
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </Card>

      <Sheet open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent className="sm:max-w-lg">
          {open && (
            <>
              <SheetHeader>
                <SheetTitle>{open.name}</SheetTitle>
                <SheetDescription>#{open.id} · {open.owner} 创建于 10月{open.id - 20}日</SheetDescription>
              </SheetHeader>
              <div className="flex flex-col gap-5 overflow-y-auto px-4 text-sm">
                <Field orientation="horizontal">
                  <FieldContent>
                    <FieldLabel htmlFor="a-on">启用中</FieldLabel>
                    <FieldDescription>关掉后不再触发，已建的 webhook 保留。</FieldDescription>
                  </FieldContent>
                  <Switch id="a-on" checked={items.find((a) => a.id === open.id)!.enabled} onCheckedChange={(v) => toggle(open.id, v)} />
                </Field>
                <Separator />
                <dl className="grid grid-cols-[6rem_1fr] gap-y-3">
                  <dt className="text-muted-foreground">做什么</dt><dd>{open.goal}</dd>
                  <dt className="text-muted-foreground">触发</dt><dd>{open.trigger} · {open.rule}</dd>
                  <dt className="text-muted-foreground">频率上限</dt><dd>10 分钟内最多 5 次</dd>
                  <dt className="text-muted-foreground">上次触发</dt><dd>{open.last}{open.lastOk ? "" : " · 失败"}</dd>
                  <dt className="text-muted-foreground">模型</dt><dd>gpt-5.1</dd>
                </dl>
                <Separator />
                <div className="flex flex-col gap-2">
                  <span className="text-xs text-muted-foreground">最近运行</span>
                  <ItemGroup>
                    {["今天", "昨天", "10月23日", "10月22日"].map((d, i) => (
                      <Item key={d} size="xs">
                        <ItemContent><ItemTitle className="font-normal tabular-nums">{d} {open.rule.match(/\d\d:\d\d/)?.[0] ?? "14:12"}</ItemTitle></ItemContent>
                        <ItemActions><StatusBadge tone={i === 1 && !open.lastOk ? "bad" : "ok"}>{i === 1 && !open.lastOk ? "失败" : "完成"}</StatusBadge></ItemActions>
                      </Item>
                    ))}
                  </ItemGroup>
                </div>
              </div>
              <SheetFooter className="flex-row justify-between">
                <AlertDialog>
                  <AlertDialogTrigger asChild><Button variant="destructive">取消这条自动化</Button></AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>取消这条自动化？</AlertDialogTitle>
                      <AlertDialogDescription>「{open.name}」会被删除，它建过的 webhook 会一起撤掉。这一步不能撤销。</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>留着</AlertDialogCancel>
                      <AlertDialogAction variant="destructive" onClick={() => { setItems((all) => all.filter((a) => a.id !== open.id)); setOpen(null); toast("已取消这条自动化") }}>取消自动化</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
                <Button variant="outline"><Pencil data-icon="inline-start" />编辑</Button>
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>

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
                <FieldLabel htmlFor="n-time">时间</FieldLabel>
                <Input id="n-time" type="time" defaultValue="09:00" />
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
    </div>
  )
}
