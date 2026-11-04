import { Progress } from "@/components/ui/progress"
import { CardDescription } from "@/components/ui/card"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useEffect, useMemo, useState } from "react"
import { AudioLines, Check, ChevronDown, ChevronRight, Copy, ListTodo, MessagesSquare, Monitor, Plus, Zap } from "lucide-react"
import { toast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Kbd } from "@/components/ui/kbd"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Item, ItemActions, ItemContent, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { FillerRows, ListTable, NameCell, PageEmpty, RowMenu, TablePager, usePaged } from "@/components/page-table"
import { Textarea } from "@/components/ui/textarea"
import { TaskBadge } from "@/components/status"
import { checklist, tasks as seed, type Task } from "@/data"
import { useDemo } from "@/demo"
import { tr } from "@/i18n"

const FILTERS = [
  { id: "all", label: tr("全部"), match: () => true },
  { id: "routine", label: tr("自动化"), match: (t: Task) => t.source === tr("自动化|来源") },
  { id: "review", label: tr("待批准"), match: (t: Task) => t.status === "review" },
  { id: "failed", label: tr("失败"), match: (t: Task) => t.status === "failed" },
  { id: "done", label: tr("已完成"), match: (t: Task) => t.status === "done" },
]
const SOURCE_ICON: Record<string, typeof Zap> = { [tr("飞书")]: MessagesSquare, [tr("控制台")]: Monitor, [tr("自动化|来源")]: Zap, [tr("实时对话")]: AudioLines }

export function ActivityPage() {
  const { fresh } = useDemo()
  const [items, setItems] = useState(fresh ? [] : seed)
  const [filter, setFilter] = useState("all")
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
  const paged = usePaged(all, filter)
  // A first login starts the checklist at 0/6.
  const steps = fresh ? checklist.map((s) => ({ ...s, done: false })) : checklist
  const done = steps.filter((s) => s.done)
  const todo = steps.filter((s) => !s.done)

  const decide = (task: Task, ok: boolean) => {
    setItems((all) => all.map((t) => (t.id === task.id ? { ...t, status: ok ? "running" : "failed", approval: undefined } : t)))
    setOpen(null)
    toast(ok ? tr("已批准 — 正在执行") : tr("已拒绝，什么都没做"), { description: task.title })
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Getting started, compact: where you are (a line, a slim bar and n/m), the steps left as
          links onward, the finished ones folded behind one line. Skip hides the card. */}
      {!skipped && (
        <Collapsible open={setupOpen} onOpenChange={setSetupOpen}>
          <Card className="gap-0 py-0">
            <CardHeader className="py-4">
              <CardTitle>{tr("开始使用")}</CardTitle>
              <CardDescription>{tr("还差 {0} 步，Stevin 就能替团队干活了。", [todo.length])}</CardDescription>
              <CardAction className="flex h-5.5 items-center gap-3">
                <div className="hidden items-center gap-2 sm:flex">
                  <Progress value={(done.length / steps.length) * 100} className="h-1.5 w-20" />
                  <span className="text-xs text-muted-foreground tabular-nums">{done.length}/{steps.length}</span>
                </div>
                <Button variant="ghost" size="sm" className="text-text-secondary" onClick={() => setSkipped(true)}>{tr("跳过")}</Button>
                <CollapsibleTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label={setupOpen ? tr("折叠") : tr("展开")}>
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
                {done.length > 0 && <Collapsible open={doneOpen} onOpenChange={setDoneOpen}>
                  <CollapsibleTrigger asChild>
                    <Button variant="ghost" size="sm" className="mt-1 -ml-0.5 w-fit font-normal text-muted-foreground">
                      <Check />{tr("已完成 {0} 项", [done.length])}
                      <ChevronDown className={`transition-transform ${doneOpen ? "" : "-rotate-90"}`} />
                    </Button>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    {/* The finished steps are only a record: 28-tall lines, no gaps, the tick on the
                        numbers' column above. */}
                    <ul className="flex flex-col">
                      {done.map((s) => (
                        <li key={s.key} className="flex h-7 items-center gap-2 px-3 text-sm text-muted-foreground">
                          <span className="flex w-6 justify-center"><Check className="size-3.5 text-success" /></span>
                          <span className="truncate line-through">{s.key}</span>
                        </li>
                      ))}
                    </ul>
                  </CollapsibleContent>
                </Collapsible>}
              </CardContent>
            </CollapsibleContent>
          </Card>
        </Collapsible>
      )}

      {items.length === 0 ? (
        // No task yet (a first login): what a task is and where one comes from.
        <PageEmpty icon={<ListTodo />} title={tr("还没有任务")} description={tr("在飞书里 @Stevin 说要做什么，或者在这里新建一个。每个任务和它的进度都会出现在这里。")}>
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="secondary" onClick={() => setCreating(true)}><Plus data-icon="inline-start" />{tr("新建任务")}</Button>
            <Button variant="secondary" asChild><a href="#live"><AudioLines data-icon="inline-start" />{tr("开始一次实时对话")}</a></Button>
          </div>
        </PageEmpty>
      ) : (
      <div className="flex flex-col gap-3">
        {/* The filters are the console's segmented control: shadcn's TabsList is that look. */}
        {/* 新建任务 on the segments' line, at its right end (not in the top bar). */}
        <div className="flex items-center gap-2">
        <Tabs value={filter} onValueChange={setFilter} className="min-w-0">
          <TabsList className="max-w-full justify-start overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {FILTERS.map((f) => (
              <TabsTrigger key={f.id} value={f.id} className="gap-1.5 px-3">
                {f.label}<span className="text-muted-foreground tabular-nums">{items.filter(f.match).length}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button className="ml-auto shrink-0" onClick={() => setCreating(true)} aria-label={tr("新建任务")}><Plus data-icon="inline-start" className="max-sm:m-0" /><span className="max-sm:hidden">{tr("新建任务")}</span></Button>
            </TooltipTrigger>
            <TooltipContent className="flex items-center gap-2">{tr("新建任务")}<Kbd>N</Kbd></TooltipContent>
          </Tooltip>
        </div>

        <ListTable>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{tr("任务")}</TableHead>
              <TableHead className="hidden w-48 md:table-cell">{tr("来源")}</TableHead>
              <TableHead className="w-32">{tr("状态")}</TableHead>
              <TableHead className="hidden w-24 sm:table-cell">{tr("时间")}</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {paged.rows.map((t) => {
              const Icon = SOURCE_ICON[t.source]
              return (
                <TableRow key={t.id} className="cursor-pointer" onClick={() => setOpen(t)}>
                  <TableCell className="max-w-0"><NameCell icon={<Icon />} title={t.title} /></TableCell>
                  <TableCell className="hidden md:table-cell">{t.source} · {t.model}</TableCell>
                  <TableCell><TaskBadge status={t.status} /></TableCell>
                  <TableCell className="hidden sm:table-cell text-muted-foreground! tabular-nums">{t.day === tr("今天") ? t.time : t.day}</TableCell>
                  <TableCell>
                    <RowMenu items={[
                      { label: tr("查看详情"), onSelect: () => setOpen(t) },
                      ...(t.source === tr("自动化|来源") ? [{ label: tr("查看来源自动化"), href: "#automations" }] : []),
                      ...(t.status === "failed" ? [{ label: tr("复制为新任务"), onSelect: () => setCreating(true) }] : []),
                    ]} />
                  </TableCell>
                </TableRow>
              )
            })}
            <FillerRows paged={paged} cols={5} />
          </TableBody>
        </ListTable>

        <TablePager paged={paged} />
      </div>
      )}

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
                    <AlertTitle>{tr("等待你批准")}</AlertTitle>
                    <AlertDescription>{open.approval}</AlertDescription>
                  </Alert>
                )}
                <section className="flex flex-col gap-1.5">
                  <span className="text-xs text-muted-foreground">{tr("目标")}</span>
                  <p className="text-sm">{open.goal}</p>
                </section>
                <section className="flex flex-col gap-1.5">
                  <span className="text-xs text-muted-foreground">{tr("步骤")}</span>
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
                    <span className="text-xs text-muted-foreground">{tr("结果")}</span>
                    <Item variant="muted" className="bg-sidebar"><ItemContent className="text-sm">{open.result}</ItemContent></Item>
                  </section>
                )}
              </div>
              <SheetFooter className="flex-row justify-end">
                {open.status === "review" ? (
                  <>
                    <Button variant="outline" onClick={() => decide(open, false)}>{tr("拒绝")}</Button>
                    <Button onClick={() => decide(open, true)}>{tr("批准")}</Button>
                  </>
                ) : (
                  <>
                    <Button variant="outline" onClick={() => toast(tr("已复制结果"))}><Copy data-icon="inline-start" />{tr("复制结果")}</Button>
                    <Button variant="outline" onClick={() => { setOpen(null); setCreating(true) }}>{tr("复制为新任务")}</Button>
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
            <SheetTitle>{tr("新建任务")}</SheetTitle>
            <SheetDescription>{tr("Stevin 会在后台完成，需要审批的动作会先停下来问你。")}</SheetDescription>
          </SheetHeader>
          <form
            id="create"
            className="flex flex-1 flex-col px-4"
            onSubmit={(e) => {
              e.preventDefault()
              const title = new FormData(e.currentTarget).get("title") as string
              setItems((all) => [{ ...all[0], id: all[0].id + 1, title, status: "running", requester: tr("陈思远"), source: tr("控制台"), day: tr("今天"), time: "14:45", steps: [tr("已开始")], result: undefined }, ...all])
              setCreating(false)
              toast(tr("任务已启动"), { description: title })
            }}
          >
            <FieldGroup className="flex-1">
              <Field>
                <FieldLabel htmlFor="f-title">{tr("标题")}</FieldLabel>
                <Input id="f-title" name="title" placeholder={tr("例如：整理本周客户反馈")} required maxLength={120} />
              </Field>
              <Field className="flex-1">
                <FieldLabel htmlFor="f-goal">{tr("要做什么")}</FieldLabel>
                <Textarea id="f-goal" name="goal" className="min-h-48 flex-1" placeholder={tr("把本周飞书客服群里的反馈按产品模块归类，写进「客户反馈」多维表格…")} required />
                <FieldDescription>{tr("说清楚目标、范围和交付到哪里，越具体越好。")}</FieldDescription>
              </Field>
            </FieldGroup>
          </form>
          <SheetFooter className="flex-row justify-end">
            <Button variant="outline" onClick={() => setCreating(false)}>{tr("取消")}</Button>
            <Button type="submit" form="create">{tr("运行")}</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  )
}
