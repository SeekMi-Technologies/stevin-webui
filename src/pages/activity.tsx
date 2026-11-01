import { Progress } from "@/components/ui/progress"
import { CardDescription } from "@/components/ui/card"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useEffect, useMemo, useState } from "react"
import { AudioLines, Check, ChevronDown, ChevronRight, Copy, MessagesSquare, Monitor, Zap } from "lucide-react"
import { toast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Item, ItemActions, ItemContent, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item"
import { Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious } from "@/components/ui/pagination"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ListTable, NameCell, RowMenu } from "@/components/page-table"
import { Textarea } from "@/components/ui/textarea"
import { TaskBadge } from "@/components/status"
import { checklist, tasks as seed, type Task } from "@/data"

const FILTERS = [
  { id: "all", label: "全部", match: () => true },
  { id: "routine", label: "自动化", match: (t: Task) => t.source === "自动化" },
  { id: "review", label: "待批准", match: (t: Task) => t.status === "review" },
  { id: "failed", label: "失败", match: (t: Task) => t.status === "failed" },
  { id: "done", label: "已完成", match: (t: Task) => t.status === "done" },
]
const PAGE = 8
const SOURCE_ICON = { 飞书: MessagesSquare, 控制台: Monitor, 自动化: Zap, 实时对话: AudioLines } as const

export function ActivityPage() {
  const [items, setItems] = useState(seed)
  const [filter, setFilter] = useState("all")
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState<Task | null>(null)
  const [creating, setCreating] = useState(false)
  const [setupOpen, setSetupOpen] = useState(true)
  const [skipped, setSkipped] = useState(false)
  const [doneOpen, setDoneOpen] = useState(false)
  useEffect(() => {
    const on = () => setCreating(true)
    window.addEventListener("hl:new-task", on)
    return () => window.removeEventListener("hl:new-task", on)
  }, [])

  const all = useMemo(() => items.filter(FILTERS.find((f) => f.id === filter)!.match), [items, filter])
  const pages = Math.max(1, Math.ceil(all.length / PAGE))
  const rows = all.slice((page - 1) * PAGE, page * PAGE)
  const done = checklist.filter((s) => s.done)
  const todo = checklist.filter((s) => !s.done)

  const decide = (task: Task, ok: boolean) => {
    setItems((all) => all.map((t) => (t.id === task.id ? { ...t, status: ok ? "running" : "failed", approval: undefined } : t)))
    setOpen(null)
    toast(ok ? "已批准 — 正在执行" : "已拒绝，什么都没做", { description: task.title })
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Getting started, compact: where you are (a line, a slim bar and n/m), the steps left as
          links onward, the finished ones folded behind one line. Skip hides the card. */}
      {!skipped && (
        <Collapsible open={setupOpen} onOpenChange={setSetupOpen}>
          <Card className="gap-0 py-0">
            <CardHeader className="py-4">
              <CardTitle>开始使用</CardTitle>
              <CardDescription>还差 {todo.length} 步，Stevin 就能替团队干活了。</CardDescription>
              <CardAction className="flex items-center gap-3 self-center">
                <div className="hidden items-center gap-2 sm:flex">
                  <Progress value={(done.length / checklist.length) * 100} className="h-1.5 w-20" />
                  <span className="text-xs text-muted-foreground tabular-nums">{done.length}/{checklist.length}</span>
                </div>
                <Button variant="ghost" size="sm" className="text-text-secondary" onClick={() => setSkipped(true)}>跳过</Button>
                <CollapsibleTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label={setupOpen ? "折叠" : "展开"}>
                    <ChevronDown className={`transition-transform ${setupOpen ? "" : "-rotate-90"}`} />
                  </Button>
                </CollapsibleTrigger>
              </CardAction>
            </CardHeader>
            <CollapsibleContent>
              <CardContent className="flex flex-col gap-1 pt-0 pb-3">
                {todo.map((s, i) => (
                  <Item key={s.key} variant="outline" size="sm" asChild className="hover:bg-accent/60">
                    <a href="#">
                      <ItemMedia>
                        <span className="flex size-6 items-center justify-center rounded-full bg-primary text-xs font-medium text-primary-foreground tabular-nums">{done.length + i + 1}</span>
                      </ItemMedia>
                      <ItemContent><ItemTitle>{s.key}</ItemTitle></ItemContent>
                      <ItemActions><ChevronRight className="size-4 text-muted-foreground" /></ItemActions>
                    </a>
                  </Item>
                ))}
                <Collapsible open={doneOpen} onOpenChange={setDoneOpen}>
                  <CollapsibleTrigger asChild>
                    <Button variant="ghost" size="sm" className="mt-1 w-fit font-normal text-muted-foreground">
                      <Check />已完成 {done.length} 项
                      <ChevronDown className={`transition-transform ${doneOpen ? "" : "-rotate-90"}`} />
                    </Button>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <ItemGroup className="gap-0">
                      {done.map((s) => (
                        <Item key={s.key} size="sm" className="py-1.5 text-muted-foreground">
                          <ItemMedia><span className="flex size-6 items-center justify-center"><Check className="size-4 text-success" /></span></ItemMedia>
                          <ItemContent><ItemTitle className="font-normal text-muted-foreground line-through">{s.key}</ItemTitle></ItemContent>
                        </Item>
                      ))}
                    </ItemGroup>
                  </CollapsibleContent>
                </Collapsible>
              </CardContent>
            </CollapsibleContent>
          </Card>
        </Collapsible>
      )}

      <div className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">任务</h2>
        {/* The filters are the console's segmented control: shadcn's TabsList is that look. */}
        <Tabs value={filter} onValueChange={(v) => { setFilter(v); setPage(1) }}>
          <TabsList className="max-w-full justify-start overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {FILTERS.map((f) => (
              <TabsTrigger key={f.id} value={f.id} className="gap-1.5 px-3">
                {f.label}<span className="text-muted-foreground tabular-nums">{items.filter(f.match).length}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <ListTable>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-full">任务</TableHead>
              <TableHead className="hidden md:table-cell">来源</TableHead>
              <TableHead>状态</TableHead>
              <TableHead className="hidden sm:table-cell">时间</TableHead>
              <TableHead className="w-8" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((t) => {
              const Icon = SOURCE_ICON[t.source]
              return (
                <TableRow key={t.id} className="cursor-pointer" onClick={() => setOpen(t)}>
                  <TableCell className="max-w-0"><NameCell icon={<Icon />} title={t.title} /></TableCell>
                  <TableCell className="hidden md:table-cell">{t.source} · {t.model}</TableCell>
                  <TableCell><TaskBadge status={t.status} /></TableCell>
                  <TableCell className="hidden sm:table-cell text-muted-foreground! tabular-nums">{t.day === "今天" ? t.time : t.day}</TableCell>
                  <TableCell>
                    <RowMenu items={[
                      { label: "查看详情", onSelect: () => setOpen(t) },
                      ...(t.source === "自动化" ? [{ label: "查看来源自动化", href: "#automations" }] : []),
                      ...(t.status === "failed" ? [{ label: "复制为新任务", onSelect: () => setCreating(true) }] : []),
                    ]} />
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </ListTable>

        {pages > 1 && (
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">第 {(page - 1) * PAGE + 1}–{Math.min(page * PAGE, all.length)} 条，共 {all.length} 条</span>
            <Pagination className="mx-0 w-auto">
              <PaginationContent>
                <PaginationItem><PaginationPrevious text="上一页" href="#activity" aria-disabled={page === 1} className={page === 1 ? "pointer-events-none opacity-50" : ""} onClick={(e) => { e.preventDefault(); setPage(page - 1) }} /></PaginationItem>
                {Array.from({ length: pages }, (_, i) => (
                  <PaginationItem key={i}><PaginationLink href="#activity" isActive={page === i + 1} onClick={(e) => { e.preventDefault(); setPage(i + 1) }}>{i + 1}</PaginationLink></PaginationItem>
                ))}
                <PaginationItem><PaginationNext text="下一页" href="#activity" aria-disabled={page === pages} className={page === pages ? "pointer-events-none opacity-50" : ""} onClick={(e) => { e.preventDefault(); setPage(page + 1) }} /></PaginationItem>
              </PaginationContent>
            </Pagination>
          </div>
        )}
      </div>

      <Sheet open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent className="sm:max-w-lg">
          {open && (
            <>
              <SheetHeader>
                <div className="flex items-center gap-2">
                  <TaskBadge status={open.status} />
                  <span className="text-xs text-muted-foreground">#{open.id}</span>
                </div>
                <SheetTitle>{open.title}</SheetTitle>
                <SheetDescription>{open.requester} · {open.source} · {open.day} {open.time} · {open.model}</SheetDescription>
              </SheetHeader>
              <div className="flex flex-col gap-5 overflow-y-auto px-4">
                {open.approval && (
                  <Alert>
                    <AlertTitle>等待你批准</AlertTitle>
                    <AlertDescription>{open.approval}</AlertDescription>
                  </Alert>
                )}
                <section className="flex flex-col gap-1.5">
                  <span className="text-xs text-muted-foreground">目标</span>
                  <p className="text-sm">{open.goal}</p>
                </section>
                <section className="flex flex-col gap-1.5">
                  <span className="text-xs text-muted-foreground">步骤</span>
                  <ItemGroup>
                    {open.steps.map((s, i) => (
                      <Item key={i} size="xs">
                        <ItemMedia><span className="flex size-5 items-center justify-center rounded-full bg-muted text-xs tabular-nums">{i + 1}</span></ItemMedia>
                        <ItemContent><ItemTitle className="font-normal">{s}</ItemTitle></ItemContent>
                      </Item>
                    ))}
                  </ItemGroup>
                </section>
                {open.result && (
                  <section className="flex flex-col gap-1.5">
                    <span className="text-xs text-muted-foreground">结果</span>
                    <Item variant="muted"><ItemContent className="text-sm">{open.result}</ItemContent></Item>
                  </section>
                )}
              </div>
              <SheetFooter className="flex-row justify-end">
                {open.status === "review" ? (
                  <>
                    <Button variant="outline" onClick={() => decide(open, false)}>拒绝</Button>
                    <Button onClick={() => decide(open, true)}>批准</Button>
                  </>
                ) : (
                  <>
                    <Button variant="outline" onClick={() => toast("已复制结果")}><Copy data-icon="inline-start" />复制结果</Button>
                    <Button variant="outline" onClick={() => { setOpen(null); setCreating(true) }}>复制为新任务</Button>
                  </>
                )}
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>

      <Sheet open={creating} onOpenChange={setCreating}>
        <SheetContent className="sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>新建任务</SheetTitle>
            <SheetDescription>Stevin 会在后台完成，需要审批的动作会先停下来问你。</SheetDescription>
          </SheetHeader>
          <form
            id="create"
            className="flex flex-1 flex-col px-4"
            onSubmit={(e) => {
              e.preventDefault()
              const title = new FormData(e.currentTarget).get("title") as string
              setItems((all) => [{ ...all[0], id: all[0].id + 1, title, status: "running", requester: "陈思远", source: "控制台", day: "今天", time: "14:45", steps: ["已开始"], result: undefined }, ...all])
              setCreating(false)
              toast("任务已启动", { description: title })
            }}
          >
            <FieldGroup className="flex-1">
              <Field>
                <FieldLabel htmlFor="f-title">标题</FieldLabel>
                <Input id="f-title" name="title" placeholder="例如：整理本周客户反馈" required maxLength={120} />
              </Field>
              <Field className="flex-1">
                <FieldLabel htmlFor="f-goal">要做什么</FieldLabel>
                <Textarea id="f-goal" name="goal" className="min-h-48 flex-1" placeholder="把本周飞书客服群里的反馈按产品模块归类，写进「客户反馈」多维表格…" required />
                <FieldDescription>说清楚目标、范围和交付到哪里，越具体越好。</FieldDescription>
              </Field>
            </FieldGroup>
          </form>
          <SheetFooter className="flex-row justify-end">
            <Button variant="outline" onClick={() => setCreating(false)}>取消</Button>
            <Button type="submit" form="create">运行</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  )
}
