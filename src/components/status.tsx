import { cn } from "@/lib/utils"
import { STATUS_LABEL, type TaskStatus } from "@/data"

type Tone = "ok" | "info" | "warn" | "bad" | "idle" | "running"

// A status is a coloured dot and its word, no box: in a long list a row of solid colour blocks
// is loud and outlined boxes look cramped; a column of dots scans and lines up with the
// row's other text. Running's dot breathes.
const DOT = {
  ok: "bg-chart-2",
  info: "bg-info-border",
  warn: "bg-chart-3",
  bad: "bg-destructive",
  idle: "bg-muted-foreground/60",
  running: "bg-violet animate-pulse",
} as const

export function StatusBadge({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm whitespace-nowrap text-foreground">
      <span className={cn("size-2 shrink-0 rounded-full", DOT[tone])} aria-hidden="true" />
      {children}
    </span>
  )
}

const TASK_TONE: Record<TaskStatus, Tone> = {
  running: "running",
  review: "warn",
  done: "ok",
  failed: "bad",
  queued: "idle",
  cancelled: "idle",
}

export function TaskBadge({ status }: { status: TaskStatus }) {
  return <StatusBadge tone={TASK_TONE[status]}>{STATUS_LABEL[status]}</StatusBadge>
}

export function PageToolbar({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("flex flex-wrap items-center gap-2", className)}>{children}</div>
}
