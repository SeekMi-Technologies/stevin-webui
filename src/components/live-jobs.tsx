// Work a call starts: what it is doing, what it asks you to approve, and what came back.
import * as React from "react"
import { Check, ChevronDown, ChevronUp, Copy, LoaderCircle, Mic } from "lucide-react"
import { Markdown } from "@/components/markdown"
import { Button } from "@/components/ui/button"
import { Item, ItemFooter, ItemTitle } from "@/components/ui/item"
import { Spinner } from "@/components/ui/spinner"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace"
import { tr } from "@/i18n"
import { type Job } from "@/lib/live-call"
import { pathOf } from "@/lib/router"
import { useSession } from "@/session"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"

type DecideJob = (job: Job, choice: "send" | "drop" | "approved" | "rejected" | "cancel") => void

export function ApprovalCard({
  job,
  onDecide,
  voiceHint,
  muted,
}: {
  job: Job
  onDecide?: DecideJob
  voiceHint?: boolean
  muted?: boolean
}) {
  const { visible } = useSession()
  const isApproval = job.state === "approval"
  const title = job.title || job.request
  const heading = isApproval ? tr("等待你批准") : tr("需要你确认")
  return (
    <div className="w-full shrink-0">
      <Item
        variant="outline"
        role="group"
        aria-label={heading}
        className="flex-col items-stretch gap-3 rounded-xl bg-background p-4 text-left motion-safe:animate-in motion-safe:fade-in"
      >
        <div className="flex items-center justify-between gap-2">
          <ItemTitle className="min-w-0 leading-6">{heading}</ItemTitle>
          <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
            <span className="size-1.5 rounded-full bg-warning" aria-hidden="true" />
            {tr("待处理")}
          </span>
        </div>
        <div className="max-h-56 overflow-y-auto rounded-xl bg-secondary px-3 py-2.5 text-sm leading-6 whitespace-pre-wrap [overflow-wrap:anywhere] text-foreground">
          {title}
        </div>
        {job.error && <p className="text-xs text-destructive">{job.error}</p>}
        {onDecide ? <ItemFooter className="flex-wrap items-center justify-between gap-2">
          {voiceHint && !isApproval ? (
            <p className="flex min-w-0 items-center gap-1.5 text-xs leading-5 text-muted-foreground">
              <Mic className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {muted ? tr("麦克风已静音，请用按钮确认。") : tr("也可以直接说「好」或「不」")}
              </span>
            </p>
          ) : (
            <span />
          )}
          <div className="ml-auto flex items-center gap-2">
            <Button
              variant="ghost"
              disabled={!!job.deciding}
              onClick={() => onDecide(job, isApproval ? "rejected" : "drop")}
            >
              {isApproval ? tr("拒绝") : tr("放弃")}
            </Button>
            <Button
              disabled={!!job.deciding}
              onClick={() => onDecide(job, isApproval ? "approved" : "send")}
            >
              {job.deciding === "yes" ? <Spinner /> : null}
              {isApproval ? tr("批准") : tr("确认")}
            </Button>
          </div>
        </ItemFooter> : job.task_id && visible("activity") && (
          <ItemFooter className="justify-end">
            <Button asChild>
              <a href={pathOf(`activity/${encodeURIComponent(job.task_id)}`)}>{tr("查看任务")}</a>
            </Button>
          </ItemFooter>
        )}
      </Item>
    </div>
  )
}

function ApprovalReceipt({
  title,
  state,
  detail,
}: {
  title: string
  state: "approved" | "rejected" | "cancelled"
  detail?: string
}) {
  const [open, setOpen] = React.useState(false)
  const label =
    state === "approved"
      ? tr("已批准")
      : state === "rejected"
        ? tr("已拒绝")
        : tr("已取消")
  const hasDetail = Boolean(detail?.trim())
  const status = state === "rejected" ? "error" : undefined

  if (!hasDetail) {
    return (
      <Trace>
        <TraceLine status={status}>
          <TraceTitle>{title ? `${label} · ${title}` : label}</TraceTitle>
        </TraceLine>
      </Trace>
    )
  }

  return (
    <Trace>
      <TraceCollapsible open={open} onOpenChange={setOpen}>
        <TraceCollapsibleTrigger>
          <TraceLine status={status}>
            <TraceTitle>{title ? `${label} · ${title}` : label}</TraceTitle>
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent>
          <Markdown breaks text={detail!} className="text-xs [&_table]:text-xs" />
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  )
}

function JobResultCard({
  result,
  failed,
  forceExpanded = false,
}: {
  result: string
  failed?: boolean
  forceExpanded?: boolean
}) {
  const [collapsed, setCollapsed] = React.useState(false)
  const [expanded, setExpanded] = React.useState(false)
  const [overflows, setOverflows] = React.useState(false)
  const [copied, setCopied] = React.useState(false)
  const clipRef = React.useRef<HTMLDivElement>(null)
  const isExpanded = expanded || forceExpanded

  React.useLayoutEffect(() => {
    const el = clipRef.current
    if (!el || collapsed || isExpanded) return
    const measure = () => setOverflows(el.scrollHeight > el.clientHeight + 2)
    measure()
    if (typeof ResizeObserver === "undefined") return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [result, collapsed, isExpanded])

  const handleCopy = () => {
    void navigator.clipboard?.writeText(result).then(
      () => {
        setCopied(true)
        toast.success(tr("已复制结果"))
        window.setTimeout(() => setCopied(false), 1600)
      },
      () => toast.error(tr("复制失败")),
    )
  }

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border/80 bg-background px-4 py-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <span
          className={cn(
            "text-xs",
            failed ? "font-medium text-destructive" : "text-muted-foreground",
          )}
        >
          {tr("执行结果")}
        </span>
        <div className="-my-1 -mr-1 flex shrink-0 items-center gap-0.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={tr("复制结果")}
                onClick={handleCopy}
                className="size-6 rounded-md text-muted-foreground hover:text-foreground"
              >
                {copied ? (
                  <Check className="size-3" strokeWidth={1.65} />
                ) : (
                  <Copy className="size-3" strokeWidth={1.65} />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent>{tr("复制结果")}</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={collapsed ? tr("展开结果") : tr("收起结果")}
                aria-expanded={!collapsed}
                onClick={() => setCollapsed((v) => !v)}
                className="size-6 rounded-md text-muted-foreground hover:text-foreground"
              >
                {collapsed ? (
                  <ChevronDown className="size-3" strokeWidth={1.65} />
                ) : (
                  <ChevronUp className="size-3" strokeWidth={1.65} />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent>{collapsed ? tr("展开结果") : tr("收起结果")}</TooltipContent>
          </Tooltip>
        </div>
      </div>
      {!collapsed && (
        <div>
          <div
            ref={clipRef}
            className={cn(
              !isExpanded && "max-h-64 overflow-hidden",
              !isExpanded &&
                overflows &&
                "[mask-image:linear-gradient(to_bottom,black_calc(100%-36px),transparent)]",
            )}
          >
            <Markdown
              breaks
              text={result}
              className="[&_table]:text-[13px] [&_table]:leading-5"
            />
          </div>
          {!forceExpanded && (overflows || expanded) && (
            <div className="mt-1.5 flex justify-end">
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                {expanded ? (
                  <>
                    <ChevronUp className="size-3" />
                    <span>{tr("收起")}</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="size-3" />
                    <span>{tr("展开全部")}</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export function JobTrace({
  title,
  state,
  steps = [],
  result,
  error,
  canCancel,
  cancelling,
  onCancel,
  forceExpanded = false,
}: {
  title: string
  state: string
  steps?: { key: string; text: string; state?: string }[]
  result?: string
  error?: string
  canCancel?: boolean
  cancelling?: boolean
  onCancel?: () => void
  forceExpanded?: boolean
}) {
  const running = state === "running"
  const failed = state === "failed"
  const cancelled = state === "cancelled"
  const rejected = state === "rejected" || state === "dropped"
  const [open, setOpen] = React.useState(running)

  if (rejected || (cancelled && !result?.trim())) {
    return (
      <ApprovalReceipt
        title={title}
        state={rejected ? "rejected" : "cancelled"}
        detail={result || error}
      />
    )
  }

  const visibleSteps = steps.filter((s) => s.text && s.text !== "…")
  const items = visibleSteps.length > 0
    ? visibleSteps.map((s) => ({
        label: s.text,
        status: s.state === "failed" ? "error" : running ? "running" : "done",
      }))
    : [{
        label: title,
        status: failed ? "error" : running ? "running" : "done",
      }]
  const singleStep = items.length === 1
  const latestLabel = items[items.length - 1]?.label ?? title
  const primaryLabel = singleStep
    ? running
      ? tr("正在执行 · {0}", [items[0].label])
      : failed
        ? tr("执行失败 · {0}", [items[0].label])
        : cancelled
          ? tr("已取消 · {0}", [items[0].label])
          : items[0].label
    : running
      ? tr("正在执行…")
      : failed
        ? tr("执行失败")
        : cancelled
          ? tr("已取消")
          : tr("已执行 {0} 个步骤", [items.length])
  const secondaryLabel = !singleStep && latestLabel ? latestLabel : null
  const traceStatus = running ? "running" : failed ? "error" : undefined

  return (
    <div className="flex w-full min-w-0 flex-col gap-2.5">
      <div className="flex items-start gap-2">
        <Trace className="min-w-0 flex-1">
          {items.length > 1 ? (
            <TraceCollapsible open={open} onOpenChange={setOpen}>
              <TraceCollapsibleTrigger>
                <TraceLine status={traceStatus}>
                  <TraceTitle>{primaryLabel}</TraceTitle>
                  {secondaryLabel && (
                    <TraceDescription className="hidden max-w-60 truncate text-xs sm:inline">
                      {secondaryLabel}
                    </TraceDescription>
                  )}
                </TraceLine>
              </TraceCollapsibleTrigger>
              <TraceCollapsibleContent className="border-l-0 pt-2 pl-0">
                <div className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/80 bg-background">
                  {items.map((step, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-2.5 px-3.5 py-2.5 text-[13px] text-muted-foreground transition-colors hover:bg-muted/30"
                    >
                      {step.status === "running" && (
                        <LoaderCircle className="size-3.5 shrink-0 animate-spin" />
                      )}
                      <span className="min-w-0 flex-1 break-words text-foreground/90">
                        {step.label}
                      </span>
                      {step.status === "error" && (
                        <span className="shrink-0 text-xs font-medium text-destructive">{tr("失败")}</span>
                      )}
                    </div>
                  ))}
                </div>
              </TraceCollapsibleContent>
            </TraceCollapsible>
          ) : (
            <TraceLine status={traceStatus}>
              <TraceTitle className="whitespace-normal break-words">{primaryLabel}</TraceTitle>
            </TraceLine>
          )}
        </Trace>
        {canCancel && onCancel && (
          <Button
            size="sm"
            variant="ghost"
            className="h-6 shrink-0 px-2 text-xs text-muted-foreground"
            disabled={cancelling}
            onClick={onCancel}
          >
            {tr("取消")}
          </Button>
        )}
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
      {result?.trim() && (
        <JobResultCard result={result} failed={failed} forceExpanded={forceExpanded} />
      )}
    </div>
  )
}

export function WorkItem({ job, onDecide }: { job: Job; onDecide?: DecideJob }) {
  const waiting = job.state === "confirm" || (job.state === "approval" && !!job.approval_id)
  if (waiting) return <ApprovalCard job={job} onDecide={onDecide} />
  const running = job.state === "running"
  return (
    <JobTrace
      title={job.title || job.request || tr("正在思考…")}
      state={job.state}
      steps={job.steps}
      result={job.result}
      error={running ? job.error : undefined}
      canCancel={!!onDecide && running && job.mode === "client"}
      cancelling={!!job.deciding}
      onCancel={() => onDecide?.(job, "cancel")}
    />
  )
}
