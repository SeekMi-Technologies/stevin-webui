import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { STATUS_LABEL, type TaskStatus } from "@/data"

type Tone = "ok" | "info" | "warn" | "bad" | "idle" | "running"

const VARIANT = {
  ok: "success",
  info: "info",
  warn: "warning",
  bad: "destructive",
  idle: "secondary",
  running: "running",
} as const

export function StatusBadge({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return <Badge variant={VARIANT[tone]}>{children}</Badge>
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
