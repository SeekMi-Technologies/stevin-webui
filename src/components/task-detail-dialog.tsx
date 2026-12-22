import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowRight, CircleAlert, CircleX, Clock, Copy, Hand, X, Zap } from "lucide-react"

import { DetailTabs, HeadStep, Panel, PanelRow, Prop } from "@/components/detail"
import { Markdown } from "@/components/markdown"
import { LoadError } from "@/components/list-states"
import { ScrollBox } from "@/components/scroll-box"
import { BESIDE_TEXT, TaskBadge } from "@/components/status"
import { Alert, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Skeleton, SkeletonGroup } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Written } from "@/components/when"
import { automations } from "@/demo"
import type { Task } from "@/lib/domain-labels"
import { tr } from "@/i18n"
import { api, ApiError, errorText } from "@/lib/api"
import { toTask, type CoreTaskDetail, type Decision } from "@/lib/tasks"
import { toast } from "@/lib/toast"
import { cn, ICON_LINK } from "@/lib/utils"
import { useSession } from "@/session"

export const taskQuery = (id: string) => ({
  queryKey: ["tasks", "detail", id],
  queryFn: () => api<CoreTaskDetail>(`/api/tasks/${encodeURIComponent(id)}`),
})

function Part({ title, tone, children }: { title: React.ReactNode; tone?: "warning" | "destructive"; children: React.ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-2">
      <div className="flex min-h-6 items-center gap-2">
        <h3 className={cn("flex items-center gap-2 text-sm font-medium", tone === "warning" && "text-warning", tone === "destructive" && "text-destructive")}>
          {title}
        </h3>
      </div>
      {children}
    </section>
  )
}

function TaskSkeleton({ wholeBody = false }: { wholeBody?: boolean }) {
  return wholeBody ? (
    <SkeletonGroup aria-label={tr("加载中")} className="flex min-h-0 flex-1 flex-col">
      <div className="mx-6 flex h-10 shrink-0 items-end gap-5 max-sm:mx-4">
        <Skeleton className="mb-2 h-4 w-12" />
        <Skeleton className="mb-2 h-4 w-10" />
      </div>
      <div className="grid min-w-0 flex-1 content-start items-start gap-x-10 gap-y-6 px-6 py-5 max-sm:px-4 md:grid-cols-[minmax(0,1fr)_13rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <div className="flex flex-col gap-2"><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-11/12" /><Skeleton className="h-4 w-4/5" /></div>
          <div className="flex flex-col gap-2"><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-5/6" /></div>
        </div>
        <div className="flex min-w-0 flex-col gap-5 max-md:grid max-md:grid-cols-2 max-md:gap-x-10 max-md:border-t max-md:pt-5">
          {Array.from({ length: 5 }, (_, i) => <div key={i} className="flex flex-col gap-2"><Skeleton className="h-3 w-16" /><Skeleton className="h-4 w-32 max-w-full" /></div>)}
        </div>
      </div>
    </SkeletonGroup>
  ) : (
    <SkeletonGroup aria-label={tr("加载中")} className="flex flex-col gap-2">
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-11/12" />
      <Skeleton className="h-4 w-2/3" />
    </SkeletonGroup>
  )
}

export function TaskDetailDialog({
  openKey,
  summary,
  onClose,
  previous,
  next,
  onCopyAsNew,
  onDecideLocal,
}: {
  openKey: string | null
  summary?: Task | null
  onClose: () => void
  previous?: () => void
  next?: () => void
  onCopyAsNew?: (task: Task) => void
  onDecideLocal?: (task: Task, ok: boolean) => void
}) {
  const { live, can } = useSession()
  const queries = useQueryClient()
  const [part, setPart] = React.useState<{ of: string; tab: "overview" | "goal" | "steps" } | null>(null)
  const [expandedAffectedFor, setExpandedAffectedFor] = React.useState<string | null>(null)
  const showAllAffected = expandedAffectedFor === openKey

  const detail = useQuery({
    ...taskQuery(openKey!),
    enabled: live && !!openKey,
    refetchInterval: (q) => ["queued", "in_progress"].includes(q.state.data?.status ?? "") ? 3000 : false,
  })

  const taskOpen: Task | null = !openKey
    ? null
    : live
      ? (detail.data ? toTask(detail.data) : summary ?? null)
      : summary ?? null

  const tab = part && part.of === openKey && (part.tab !== "steps" || taskOpen?.steps.length) && (part.tab !== "goal" || taskOpen?.goal)
    ? part.tab
    : "overview"

  const decision = useMutation({
    mutationFn: ({ task, ok, remember }: { task: Task; ok: boolean; remember?: boolean }) =>
      api<Decision>(`/api/tasks/${encodeURIComponent(String(task.id))}/${ok ? "approve" : "reject"}`, {
        method: "POST",
        body: remember ? { remember: true } : {},
      }),
    onSuccess: (result, { task, ok }) => {
      onClose()
      toast.success(ok ? tr("已批准") : tr("已拒绝此操作"), { description: task.title })
      if (result.warning) toast.warning(result.warning)
    },
    onError: (error) => toast.error(errorText(error)),
    onSettled: () => queries.invalidateQueries({ queryKey: ["tasks"] }),
  })

  const decide = (task: Task, ok: boolean, remember = false) => {
    if (live) {
      decision.mutate({ task, ok, remember })
      return
    }
    onDecideLocal?.(task, ok)
    onClose()
    toast.success(ok ? tr("已批准") : tr("已拒绝此操作"), { description: task.title })
  }

  const mayCreate = can("tasks:write")
  const canDecide = (task: Task) => !live || !!(task.canApprove || task.canReject)
  const detailError = detail.error && !detail.data ? (
    <LoadError title={detail.error instanceof ApiError && detail.error.status === 404 ? tr("未找到该任务") : tr("任务详情加载失败")} error={detail.error} retry={() => void detail.refetch()} />
  ) : null

  return (
    <Dialog open={!!openKey} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent
        showCloseButton={false}
        onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement).focus() }}
        onCloseAutoFocus={(e) => e.preventDefault()}
        className="flex h-[min(90vh,48rem)] w-[calc(100%-2rem)] max-w-4xl! flex-col gap-0 overflow-hidden p-0 max-sm:h-svh max-sm:w-full max-sm:max-w-full! max-sm:rounded-none"
      >
        {!taskOpen && (
          <>
            <div className="flex h-14 shrink-0 items-center gap-3 pr-3 pl-6">
              <DialogTitle className="text-base font-medium">{tr("任务")}</DialogTitle>
              <DialogDescription className="sr-only">{tr("任务")}</DialogDescription>
              <DialogClose asChild><Button variant="ghost" size="icon" className="ml-auto" aria-label={tr("关闭")}><X /></Button></DialogClose>
            </div>
            {detailError
              ? <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-1 pb-5">{detailError}</div>
              : <TaskSkeleton wholeBody />}
          </>
        )}
        {taskOpen && (
          <>
            <div className="flex h-14 shrink-0 items-center gap-3 pr-3 pl-6">
              <DialogTitle className="min-w-0 truncate text-base font-medium">{taskOpen.title}</DialogTitle>
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums max-sm:hidden">#{String(taskOpen.id).slice(0, 8)}</span>
              <DialogDescription className="sr-only">{taskOpen.goal}</DialogDescription>
              <div className="ml-auto flex shrink-0 items-center gap-1">
                {(previous || next) && <HeadStep previous={previous} next={next} />}
                <DialogClose asChild><Button variant="ghost" size="icon" aria-label={tr("关闭")}><X /></Button></DialogClose>
              </div>
            </div>
            {taskOpen.goal || taskOpen.steps.length > 0 ? (
              <DetailTabs
                className="mx-6 shrink-0 max-sm:mx-4"
                value={tab}
                onValueChange={(v) => setPart({ of: openKey!, tab: v })}
                label={tr("任务")}
                tabs={[
                  { id: "overview" as const, label: tr("概况") },
                  ...(taskOpen.goal ? [{ id: "goal" as const, label: tr("目标") }] : []),
                  ...(taskOpen.steps.length ? [{ id: "steps" as const, label: tr("步骤") }] : []),
                ]}
              />
            ) : <div className="mx-6 shrink-0 border-b max-sm:mx-4" />}
            <ScrollBox className="min-h-0 flex-1">
              <div className="grid items-start gap-x-10 gap-y-6 px-6 py-5 max-sm:px-4 md:grid-cols-[minmax(0,1fr)_13rem]">
                <div className="flex min-w-0 flex-col gap-6">
                  {detailError}
                  {tab === "overview" && (
                    <>
                      {taskOpen.approval && (() => {
                        const approvalHeading = !live || taskOpen.canApprove ? tr("等待你批准") : tr("等待审批")
                        return (
                        <Part tone={taskOpen.destructive ? "destructive" : "warning"} title={<><Hand className={BESIDE_TEXT} aria-hidden="true" />{taskOpen.destructive ? <>{approvalHeading} · {tr("删除后不可撤销")}</> : approvalHeading}</>}>
                          <div className="flex flex-col gap-1.5 text-sm">
                            {taskOpen.approvalNote && <p className="whitespace-pre-wrap">{taskOpen.approvalNote}</p>}
                            <p className={cn("whitespace-pre-wrap", live ? "font-mono text-xs leading-relaxed text-muted-foreground" : !!taskOpen.approvalNote && "text-muted-foreground")}>{taskOpen.approval}</p>
                          </div>
                          {taskOpen.affected && (
                            <div className="flex flex-col items-start gap-2">
                              <Panel role="list" className="w-full tabular-nums">
                                {(showAllAffected ? taskOpen.affected : taskOpen.affected.slice(0, 5)).map((item) => <PanelRow key={item} role="listitem" className="min-h-10">{item}</PanelRow>)}
                              </Panel>
                              {!showAllAffected && taskOpen.affected.length > 5 && (
                                <Button variant="secondary" size="sm" onClick={() => setExpandedAffectedFor(openKey)}>
                                  {tr("展开其余 {0} 个", [taskOpen.affected.length - 5])}
                                </Button>
                              )}
                            </div>
                          )}
                        </Part>
                        )
                      })()}
                      {live && openKey && detail.error && !detail.data && (
                        <Alert variant="destructive"><CircleAlert /><AlertTitle>{detail.error instanceof ApiError && detail.error.status === 404 ? tr("未找到该任务") : tr("任务详情加载失败")}</AlertTitle></Alert>
                      )}
                      {live && detail.isPending && <TaskSkeleton />}
                      {live && detail.data && (taskOpen.status === "running" || taskOpen.status === "queued") && (
                        <div role="status">
                          <Part title={<>
                            {taskOpen.status === "running" ? <Spinner aria-hidden="true" className={cn(BESIDE_TEXT, "text-info-border")} /> : <Clock className={cn(BESIDE_TEXT, "text-muted-foreground")} aria-hidden="true" />}
                            {taskOpen.status === "running" ? tr("Stevin 正在处理") : tr("排队中，将自动开始执行")}
                          </>}>
                            <p className="text-sm text-muted-foreground">{tr("完成后结果将显示在此处，你可以安全关闭此窗口。")}</p>
                          </Part>
                        </div>
                      )}
                      {taskOpen.result && (taskOpen.approval || taskOpen.error ? <Part title={tr("结果")}><Markdown text={taskOpen.result} breaks /></Part> : <Markdown text={taskOpen.result} breaks />)}
                      {taskOpen.error && (
                        <Part tone="destructive" title={<><CircleX className={BESIDE_TEXT} aria-hidden="true" />{tr("未完成")}</>}>
                          {taskOpen.errorNote && <p className="text-sm">{taskOpen.errorNote}</p>}
                          <pre className={cn("text-xs leading-relaxed whitespace-pre-wrap", taskOpen.errorNote && "text-muted-foreground")}>{taskOpen.error}</pre>
                        </Part>
                      )}
                      {taskOpen.status === "review" && live && detail.data && !canDecide(taskOpen) && (
                        <p className="text-sm text-muted-foreground">{tr("等待有审批权限的人处理。")}</p>
                      )}
                    </>
                  )}
                  {tab === "goal" && taskOpen.goal && <Markdown text={taskOpen.goal} breaks />}
                  {tab === "steps" && (
                    <Panel asChild>
                      <ol>
                        {taskOpen.steps.map((st, i) => (
                          <PanelRow asChild key={i}>
                            <li><span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-background text-xs tabular-nums">{i + 1}</span>{st}</li>
                          </PanelRow>
                        ))}
                      </ol>
                    </Panel>
                  )}
                </div>
                <div className="flex min-w-0 flex-col gap-5 text-sm max-md:grid max-md:grid-cols-2 max-md:gap-x-10 max-md:border-t max-md:pt-5 md:sticky md:top-5">
                  <Prop label={tr("状态")}><TaskBadge status={taskOpen.status} /></Prop>
                  {taskOpen.automation ? (
                    <Prop label={tr("来源")}>
                      <a href={`/automations/${taskOpen.automation}`} className={cn(ICON_LINK, "rounded-sm focus-visible:outline-1 focus-visible:outline-info-border")}>
                        <span className="truncate">{live ? taskOpen.source : <>{tr("自动化")} · {automations.find((a) => a.id === taskOpen.automation)?.name ?? taskOpen.source}</>}</span><ArrowRight />
                      </a>
                    </Prop>
                  ) : (
                    <>
                      {taskOpen.requester && <Prop label={tr("发起人")}><span>{taskOpen.requester}</span></Prop>}
                      <Prop label={tr("来源")}><span>{taskOpen.source}</span></Prop>
                    </>
                  )}
                  <Prop label={tr("时间")}><Written text={`${taskOpen.day} ${taskOpen.time}`} /></Prop>
                  <Prop label={tr("用时")}><span className="tabular-nums">{taskOpen.duration}</span></Prop>
                  <Prop label={tr("模型")}><span>{taskOpen.model}</span></Prop>
                </div>
              </div>
            </ScrollBox>
            <div className="mx-6 flex shrink-0 items-center justify-end gap-2 border-t py-4 max-sm:mx-4 max-sm:flex-wrap max-sm:[&>button]:flex-1">
              {taskOpen.automation && (
                <Button variant="ghost" className="mr-auto -ml-2.5 max-sm:w-full max-sm:justify-start" asChild>
                  <a href={`/automations/${taskOpen.automation}`}><Zap data-icon="inline-start" />{tr("查看自动化")}<ArrowRight data-icon="inline-end" /></a>
                </Button>
              )}
              {taskOpen.status === "review" ? (
                <>
                  {(!live || taskOpen.canReject) && <Button variant="secondary" disabled={decision.isPending} onClick={() => decide(taskOpen, false)}>{tr("拒绝")}</Button>}
                  {live && taskOpen.canApprove && taskOpen.rememberLabel && <Button variant="secondary" disabled={decision.isPending} onClick={() => decide(taskOpen, true, true)}>{tr("批准并始终允许 {0}", [taskOpen.rememberLabel])}</Button>}
                  {(!live || taskOpen.canApprove) && <Button variant={taskOpen.destructive ? "destructive" : "default"} disabled={decision.isPending} onClick={() => decide(taskOpen, true)}>{taskOpen.approveLabel ?? tr("批准")}</Button>}
                </>
              ) : (
                <>
                  {taskOpen.result && <Button variant="secondary" onClick={async () => { try { await navigator.clipboard.writeText(taskOpen.result!); toast.success(tr("已复制结果")) } catch { toast.error(tr("复制失败，请重试")) } }}><Copy data-icon="inline-start" />{tr("复制结果")}</Button>}
                  {mayCreate && onCopyAsNew && (
                    <Button variant="secondary" disabled={live && !detail.data} onClick={() => { onClose(); onCopyAsNew(taskOpen) }}>
                      {tr("复制为新任务")}
                    </Button>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
