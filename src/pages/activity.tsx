import { openSettings } from "@/components/settings-dialog"
import { Progress } from "@/components/ui/progress"
import { CardDescription } from "@/components/ui/card"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useEffect, useMemo, useState } from "react"
import { ArrowUpRight, AudioLines, BookOpen, Check, Hand, ChevronDown, ChevronRight, Copy, Eye, GitBranch, ListTodo, MessagesSquare, Monitor, Plus, X, Zap } from "lucide-react"
import { toast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Kbd } from "@/components/ui/kbd"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Item, ItemActions, ItemContent, ItemMedia, ItemTitle } from "@/components/ui/item"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Prop, SidePanel } from "@/components/detail"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { byName, OpenableTableRow, FillerRows, ListIcons, ListSearch, ListSort, ListTable, LogoTile, NameCell, NoMatch, PageEmpty, RowMenu, TablePager, useListTools, usePaged } from "@/components/page-table"
import { Textarea } from "@/components/ui/textarea"
import { TaskBadge, TaskStatusIcon } from "@/components/status"
import { MenuSelect } from "@/components/menu-select"
import { automations, checklist, library, people, STATUS_LABEL, tasks as seed, type Task } from "@/data"
import { useDemo } from "@/demo"
import { tr } from "@/i18n"
import { cn } from "@/lib/utils"

const FILTERS = [
  { id: "all", label: tr("全部"), match: () => true },
  { id: "routine", label: tr("自动化"), match: (t: Task) => t.source === tr("自动化|来源") },
  { id: "review", label: tr("待审批"), match: (t: Task) => t.status === "review" },
  { id: "failed", label: tr("失败"), match: (t: Task) => t.status === "failed" },
  { id: "done", label: tr("已完成"), match: (t: Task) => t.status === "done" },
]
const SOURCE_ICON: Record<string, typeof Zap> = { [tr("飞书")]: MessagesSquare, [tr("控制台")]: Monitor, [tr("自动化|来源")]: Zap, [tr("实时对话")]: AudioLines, [tr("GitHub")]: GitBranch }
const TASK_MODEL_OPTIONS = [{ value: "default", label: tr("跟随设置") }, ...["gpt-5.1", "gpt-5.1-mini", "claude-sonnet-4.5", "deepseek-v3.2"].map((model) => ({ value: model, label: model }))]
const currentUser = people.find((member) => member.role === "owner") ?? people[0]
const RUN_AS_OPTIONS = people.map((member) => ({ value: member.email, label: member.name }))

export function ActivityPage({ sub }: { sub?: string }) {
  const { fresh } = useDemo()
  const [items, setItems] = useState(fresh ? [] : seed)
  const [filter, setFilter] = useState("all")
  const [open, setOpen] = useState<Task | null>(null)
  const [showAllAffected, setShowAllAffected] = useState(false)
  const [creating, setCreating] = useState(false)
  const [taskDraft, setTaskDraft] = useState({ title: "", goal: "" })
  const [moreOpen, setMoreOpen] = useState(false)
  const [model, setModel] = useState("default")
  const [runAs, setRunAs] = useState(currentUser.email)
  const [references, setReferences] = useState<string[]>([])
  const createTask = (source?: Task) => {
    setTaskDraft({ title: source?.title ?? "", goal: source?.goal ?? "" })
    setMoreOpen(!!source?.title)
    setModel("default")
    setRunAs(currentUser.email)
    setReferences([])
    setCreating(true)
  }
  const [setupOpen, setSetupOpen] = useState(true)
  const setupKey = `stevin-setup-hidden:${fresh ? "fresh" : "demo"}`
  const [skipped, setSkipped] = useState(() => { try { return localStorage.getItem(setupKey) === "1" } catch { return false } })
  const [doneOpen, setDoneOpen] = useState(false)
  useEffect(() => {
    const on = () => {
      setTaskDraft({ title: "", goal: "" })
      setMoreOpen(false)
      setModel("default")
      setRunAs(currentUser.email)
      setReferences([])
      setCreating(true)
    }
    window.addEventListener("hl:new-task", on)
    return () => window.removeEventListener("hl:new-task", on)
  }, [])

  const all = useMemo(() => items.filter(FILTERS.find((f) => f.id === filter)!.match), [items, filter])
  const tools = useListTools(all, (t) => t.title, byName((t: Task) => t.title))
  const paged = usePaged(tools.rows, `${filter}|${tools.key}`)
  const taskOpen = sub ? items.find((t) => String(t.id) === sub) ?? null : open
  // A first login starts the checklist at 0/6.
  const steps = fresh ? checklist.map((s) => ({ ...s, done: false })) : checklist
  const done = steps.filter((s) => s.done)
  const todo = steps.filter((s) => !s.done)

  const decide = (task: Task, ok: boolean) => {
    setItems((all) => all.map((t) => (t.id === task.id ? { ...t, status: ok ? "running" : "failed", approval: undefined } : t)))
    setOpen(null)
    if (sub) location.hash = "activity"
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
              <CardDescription>{todo.length ? tr("还有 {0} 项设置待完成，可随时继续。", [todo.length]) : tr("基础设置已完成，可以开始使用。")}</CardDescription>
              <CardAction className="flex h-5.5 items-center gap-3">
                <div className="hidden items-center gap-2 sm:flex">
                  <Progress aria-label={tr("设置进度 {0}/{1}", [done.length, steps.length])} value={(done.length / steps.length) * 100} className="h-1.5 w-20" />
                  <span className="text-xs text-muted-foreground tabular-nums">{done.length}/{steps.length}</span>
                </div>
                <Button variant="ghost" size="sm" className="text-text-secondary" onClick={() => { setSkipped(true); try { localStorage.setItem(setupKey, "1") } catch { /* private browser */ } }}>{tr("跳过")}</Button>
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
                    <a href={s.href ?? "#account"} onClick={s.settings ? (e) => { e.preventDefault(); openSettings(s.settings) } : undefined}>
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

      <div className="flex flex-col gap-3">
        {/* The filters are the console's segmented control: shadcn's TabsList is that look. */}
        {/* 新建任务 on the segments' line, at its right end (not in the top bar). */}
        {/* On a phone the segments take the whole first line, the icons and 新建任务 the next. */}
        {items.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
        <Tabs value={filter} onValueChange={setFilter} className="min-w-0 max-sm:w-full">
          <TabsList className="max-w-full justify-start overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {FILTERS.map((f) => (
              <TabsTrigger key={f.id} value={f.id} aria-controls={undefined} className="gap-1.5 px-3">
                {f.label}<span className="text-muted-foreground tabular-nums">{items.filter(f.match).length}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
          <div className="ml-auto flex shrink-0 items-center gap-2">
          <ListIcons>
            <ListSearch value={tools.q} onChange={tools.setQ} label={tr("搜索任务")} />
            <ListSort value={tools.sort} onValueChange={tools.setSort} options={byName((t: Task) => t.title)} />
          </ListIcons>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button className="shrink-0" onClick={() => createTask()} aria-label={tr("新建任务")}><Plus data-icon="inline-start" className="max-sm:m-0" /><span className="max-sm:hidden">{tr("新建任务")}</span></Button>
            </TooltipTrigger>
            <TooltipContent className="flex items-center gap-2">{tr("新建任务")}<Kbd>N</Kbd></TooltipContent>
          </Tooltip>
          </div>
        </div>
        )}

        {/* No task yet (a first login): the empty state has its own actions. */}
        {items.length === 0 ? (
          <PageEmpty icon={<ListTodo />} title={tr("创建第一个任务")} description={tr("告诉 Stevin 要做什么，在这里查看进度、审批和结果。")}>
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="secondary" onClick={() => createTask()}><Plus data-icon="inline-start" />{tr("新建任务")}</Button>
            <Button variant="secondary" asChild><a href="#live"><AudioLines data-icon="inline-start" />{tr("开始一次实时对话")}</a></Button>
          </div>
        </PageEmpty>
        ) : !tools.rows.length ? <NoMatch onClear={tools.searching ? () => tools.setQ("") : undefined} /> : (
        <ListTable>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>{tr("任务")}</TableHead>
              <TableHead className="hidden w-24 md:table-cell">{tr("来源")}</TableHead>
              <TableHead className="hidden w-32 sm:table-cell">{tr("状态")}</TableHead>
              <TableHead className="hidden w-32 whitespace-nowrap sm:table-cell">{tr("时间")}</TableHead>
              <TableHead className="w-12"><span className="sr-only">{tr("操作")}</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paged.rows.map((t) => {
              const Icon = SOURCE_ICON[t.source]
              return (
                <OpenableTableRow key={t.id} className={t.status === "review" ? "[&>td:first-child]:shadow-[inset_2px_0_0_color-mix(in_oklab,var(--warning)_55%,transparent)]" : undefined} onOpen={() => { setShowAllAffected(false); setOpen(t) }}>
                  <TableCell className="max-w-0"><NameCell media={<><LogoTile className="max-sm:hidden"><Icon /></LogoTile><TaskStatusIcon status={t.status} className="hidden size-4 max-sm:block" /></>} title={t.title} sub={<span className="text-muted-foreground! sm:hidden">{t.day === tr("今天") ? t.time : t.day} · {STATUS_LABEL[t.status]}</span>} /></TableCell>
                  <TableCell className="hidden md:table-cell">{t.source}</TableCell>
                  <TableCell className="hidden sm:table-cell"><TaskBadge status={t.status} /></TableCell>
                  <TableCell className="hidden whitespace-nowrap text-muted-foreground! tabular-nums sm:table-cell">{t.day} {t.time}</TableCell>
                  <TableCell>
                    <RowMenu items={[
                      { label: tr("查看详情"), icon: Eye, onSelect: () => { setShowAllAffected(false); setOpen(t) } },
                      ...(t.automation ? [{ label: tr("查看自动化"), icon: Zap, href: `#automations/${t.automation}` }] : []),
                      ...(t.status === "failed" ? [{ label: tr("复制为新任务"), icon: Copy, onSelect: () => createTask(t) }] : []),
                    ]} />
                  </TableCell>
                </OpenableTableRow>
              )
            })}
            <FillerRows paged={paged} cols={5} />
          </TableBody>
        </ListTable>
        )}

        <TablePager paged={paged} />
      </div>

      {/* A task opens as the settings dialog does: a large dialog with a title bar (title, number,
          ✕), the body, its actions in a bar along the bottom. On a phone it fills the screen and
          the grey panel goes under the main column. */}
      <Dialog open={!!taskOpen} onOpenChange={(o) => { if (!o) { setOpen(null); setShowAllAffected(false); if (sub) location.hash = "activity" } }}>
        <DialogContent showCloseButton={false}
          className="flex max-h-[90vh] w-[calc(100%-2rem)] max-w-4xl! flex-col gap-0 overflow-hidden p-0 max-sm:h-svh max-sm:max-h-svh max-sm:w-full max-sm:max-w-full! max-sm:rounded-none">
          {taskOpen && <>
            <div className="flex h-14 shrink-0 items-center gap-3 border-b pr-3 pl-6">
              <DialogTitle className="min-w-0 truncate text-base font-medium">{taskOpen.title}</DialogTitle>
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">#{taskOpen.id}</span>
              <DialogDescription className="sr-only">{taskOpen.goal}</DialogDescription>
              <DialogClose asChild><Button variant="ghost" size="icon" className="ml-auto" aria-label={tr("关闭")}><X /></Button></DialogClose>
            </div>
            {/* The body reads as a second-level page: the main column (approval, goal, then 步骤
                and 结果 drawn as the permissions table: a 40-tall grey header row, 48-tall lines),
                the grey panel at the right with what the task is. */}
            <div className="min-h-0 overflow-y-auto max-h-[calc(90vh-8rem)] max-sm:max-h-[calc(100svh-8rem)]">
              <div className="grid items-start gap-6 p-6 max-sm:p-4 md:grid-cols-[minmax(0,1fr)_15rem]">
                <div className="flex min-w-0 flex-col gap-6">
                  {taskOpen.approval && (
                    <Alert variant="default" className={taskOpen.destructive ? "border-destructive/40" : undefined}>
                      <Hand className={taskOpen.destructive ? "text-destructive!" : undefined} />
                      <AlertTitle className={taskOpen.destructive ? "text-destructive" : undefined}>{taskOpen.destructive ? <>{tr("等待你批准")} · {tr("删除后不可撤销")}</> : tr("等待你批准")}</AlertTitle>
                      <AlertDescription>{taskOpen.approval}</AlertDescription>
                      {taskOpen.affected && (
                        <div className="col-start-2">
                          <ul className="divide-y text-sm tabular-nums">
                            {(showAllAffected ? taskOpen.affected : taskOpen.affected.slice(0, 5)).map((item) => <li key={item} className="py-1.5">{item}</li>)}
                          </ul>
                          {!showAllAffected && taskOpen.affected.length > 5 && (
                            <Button variant="ghost" size="sm" className="mt-1 h-auto px-0 text-muted-foreground" onClick={() => setShowAllAffected(true)}>
                              {tr("展开其余 {0} 个", [taskOpen.affected.length - 5])}
                            </Button>
                          )}
                        </div>
                      )}
                    </Alert>
                  )}
                  <Prop label={tr("目标")}><p className="text-base">{taskOpen.goal}</p></Prop>
                  <div className="overflow-hidden rounded-xl border">
                    <div className="flex h-10 items-center bg-muted/50 px-4 text-sm">{tr("步骤")}<span className="ml-auto text-xs text-muted-foreground tabular-nums">{tr("{0} 步", [taskOpen.steps.length])}</span></div>
                    <ol className="divide-y border-t">
                      {taskOpen.steps.map((st, i) => (
                        <li key={i} className="flex min-h-12 items-center gap-3 px-4 py-2 text-sm">
                          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-xs tabular-nums">{i + 1}</span>{st}
                        </li>
                      ))}
                    </ol>
                  </div>
                  {taskOpen.result && (
                    <div className="overflow-hidden rounded-xl border">
                      <div className="flex h-10 items-center bg-muted/50 px-4 text-sm">{tr("结果")}</div>
                      <p className="border-t px-4 py-3.5 text-sm leading-relaxed">{taskOpen.result}</p>
                    </div>
                  )}
                </div>
                <SidePanel className="max-md:grid max-md:grid-cols-2 max-md:gap-4">
                  <Prop label={tr("状态")}><TaskBadge status={taskOpen.status} /></Prop>
                  {taskOpen.automation ? (
                    <Prop label={tr("来源")}><span>{tr("自动化")} · {automations.find((a) => a.id === taskOpen.automation)?.name ?? taskOpen.source}</span></Prop>
                  ) : <>
                    <Prop label={tr("发起人")}><span>{taskOpen.requester}</span></Prop>
                    <Prop label={tr("来源")}><span>{taskOpen.source}</span></Prop>
                  </>}
                  <Prop label={tr("时间")}><span className="tabular-nums">{taskOpen.day} {taskOpen.time}</span></Prop>
                  <Prop label={tr("用时")}><span className="tabular-nums">{taskOpen.duration}</span></Prop>
                  <Prop label={tr("模型")}><span>{taskOpen.model}</span></Prop>
                </SidePanel>
              </div>
            </div>
            <div className="flex shrink-0 items-center justify-end gap-2 border-t px-6 py-3 max-sm:px-4">
              {/* A run of an automation also opens that automation's own page. */}
              {taskOpen.automation && (
                <Button variant="ghost" className="mr-auto" asChild>
                  <a href={`#automations/${taskOpen.automation}`} onClick={() => { setOpen(null); setShowAllAffected(false) }}><Zap data-icon="inline-start" />{tr("查看自动化")}<ArrowUpRight data-icon="inline-end" /></a>
                </Button>
              )}
              {taskOpen.status === "review" ? (
                <>
                  <Button variant="outline" onClick={() => decide(taskOpen, false)}>{tr("拒绝")}</Button>
                  <Button variant={taskOpen.destructive ? "destructive" : "default"} onClick={() => decide(taskOpen, true)}>{taskOpen.approveLabel ?? tr("批准")}</Button>
                </>
              ) : (
                <>
                  {taskOpen.result && <Button variant="outline" onClick={async () => { try { await navigator.clipboard.writeText(taskOpen.result!); toast(tr("已复制结果")) } catch { toast.error(tr("复制失败，请重试")) } }}><Copy data-icon="inline-start" />{tr("复制结果")}</Button>}
                  <Button variant="outline" onClick={() => { setOpen(null); setShowAllAffected(false); createTask(taskOpen) }}>{tr("复制为新任务")}</Button>
                </>
              )}
            </div>
          </>}
        </DialogContent>
      </Dialog>

      {/* 新建任务 in the same dialog, narrower and without the column. */}
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent showCloseButton={false}
          className="flex max-h-[calc(100svh-2rem)] w-[calc(100%-2rem)] max-w-2xl! flex-col gap-0 overflow-hidden p-0 max-sm:h-svh max-sm:max-h-svh max-sm:w-full max-sm:max-w-full! max-sm:rounded-none">
          <div className="flex h-14 shrink-0 items-center gap-3 border-b pr-3 pl-6">
            <DialogTitle className="text-base font-medium">{tr("新建任务")}</DialogTitle>
            <DialogDescription className="sr-only">{tr("Stevin 会在后台完成，需要审批的动作会先停下来问你。")}</DialogDescription>
            <DialogClose asChild><Button variant="ghost" size="icon" className="ml-auto" aria-label={tr("关闭")}><X /></Button></DialogClose>
          </div>
          <form
            id="create"
            className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6 py-6 max-sm:px-4"
            onSubmit={(e) => {
              e.preventDefault()
              const form = new FormData(e.currentTarget)
              const title = String(form.get("title") ?? "").trim()
              const goal = String(form.get("goal") ?? "").trim()
              if (!goal) { toast.error(tr("请输入任务目标。")); return }
              const taskTitle = title || goal.split(/\r?\n/)[0].slice(0, 40)
              const selectedMember = people.find((member) => member.email === runAs) ?? currentUser
              setItems((all) => [{ id: Math.max(0, ...all.map((t) => t.id), ...seed.map((t) => t.id)) + 1, title: taskTitle, goal, status: "running", requester: selectedMember.name, source: tr("控制台"), day: tr("今天"), time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false }), duration: "—", model: model === "default" ? "gpt-5.1" : model, steps: [tr("已开始")] }, ...all])
              setCreating(false)
              toast(tr("任务已启动"), { description: taskTitle })
            }}
          >
            <FieldGroup className="gap-4">
              <Field>
                <FieldLabel htmlFor="f-goal">{tr("要做什么")}</FieldLabel>
                <Textarea id="f-goal" name="goal" defaultValue={taskDraft.goal} autoFocus className="min-h-32 bg-sidebar dark:bg-sidebar" placeholder={tr("把本周飞书客服群里的反馈按产品模块归类，写进「客户反馈」多维表格…")} required />
                <FieldDescription>{tr("说清楚目标、范围和交付到哪里，越具体越好。Stevin 会在后台完成，需要审批的动作会先停下来问你。")}</FieldDescription>
              </Field>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="f-model">{tr("模型")}</FieldLabel>
                  <MenuSelect id="f-model" value={model} onValueChange={setModel} label={tr("模型")} options={TASK_MODEL_OPTIONS} />
                </Field>
                <Field>
                  <FieldLabel htmlFor="f-run-as">{tr("运行身份")}</FieldLabel>
                  <MenuSelect id="f-run-as" value={runAs} onValueChange={setRunAs} label={tr("运行身份")} options={RUN_AS_OPTIONS} />
                </Field>
              </div>
              <div className="flex flex-col gap-2">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" variant="outline" className="w-fit"><BookOpen data-icon="inline-start" />{tr("引用资料")}</Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="max-h-72 w-72 overflow-y-auto">
                    {library.slice(0, 8).map((item) => (
                      <DropdownMenuCheckboxItem key={item.id} checked={references.includes(String(item.id))} onCheckedChange={(checked) => setReferences((all) => checked ? [...all, String(item.id)] : all.filter((id) => id !== String(item.id)))}>
                        {item.name}
                      </DropdownMenuCheckboxItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
                {references.length > 0 && <div className="flex flex-wrap gap-1.5">
                  {references.map((id) => {
                    const item = library.find((entry) => String(entry.id) === id)
                    return item && <Badge key={id} variant="outline" className="max-w-full gap-1.5 bg-background font-normal">
                      <span className="truncate">{item.name}</span>
                      <button type="button" aria-label={tr("移除 {0}", [item.name])} onClick={() => setReferences((all) => all.filter((entry) => entry !== id))} className="flex size-4 shrink-0 items-center justify-center rounded hover:bg-muted"><X className="size-3" /></button>
                    </Badge>
                  })}
                </div>}
              </div>
              <Collapsible open={moreOpen} onOpenChange={setMoreOpen}>
                <CollapsibleTrigger asChild>
                  <Button type="button" variant="ghost" size="sm" className="-ml-2 w-fit justify-start gap-2 px-0">
                    <ChevronRight className={cn("size-4 text-muted-foreground transition-transform", moreOpen && "rotate-90")} />
                    {tr("更多选项")}
                  </Button>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <Field className="pt-2">
                    <FieldLabel htmlFor="f-title">{tr("标题")}</FieldLabel>
                    <Input id="f-title" name="title" defaultValue={taskDraft.title} placeholder={tr("留空则由 Stevin 根据描述生成")} maxLength={120} />
                  </Field>
                </CollapsibleContent>
              </Collapsible>
            </FieldGroup>
          </form>
          <div className="flex shrink-0 items-center justify-end gap-2 border-t px-6 py-3 max-sm:px-4">
            <Button variant="outline" onClick={() => setCreating(false)}>{tr("取消")}</Button>
            <Button type="submit" form="create">{tr("运行")}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
