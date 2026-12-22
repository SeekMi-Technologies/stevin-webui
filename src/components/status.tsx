import { CircleAlert, CircleCheck, CircleDashed, CircleDot, CircleX, Clock, Hand } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"
import { STATUS_LABEL, type TaskStatus } from "@/lib/domain-labels"

export type Tone = "ok" | "info" | "warn" | "bad" | "idle" | "running"

// A status is an icon and its word, no box (as shadcn's data-table example has it): each state
// its own shape, so a column scans by form as well as colour (and reads without colour) —
// done a check, failed a cross, running a turning circle, waiting a clock, off a dashed ring,
// something to look at a ring with a mark. A page may give a status its own icon (a hand for
// 待审批).
const ICON: Record<Tone, { icon: typeof CircleCheck; className: string }> = {
  ok: { icon: CircleCheck, className: "text-success" },
  info: { icon: CircleDot, className: "text-info-border" },
  warn: { icon: CircleAlert, className: "text-warning" },
  bad: { icon: CircleX, className: "text-destructive" },
  idle: { icon: CircleDashed, className: "text-muted-foreground" },
  running: { icon: Spinner as unknown as typeof CircleCheck, className: "text-info-border" },
}

// An icon beside a line of text: 14 beside 14, and up a quarter pixel to where the text's ink is
// (see index.css).
export const BESIDE_TEXT = "size-3.5! shrink-0 -translate-y-[0.25px]"

export function StatusIcon({ tone, icon, className }: { tone: Tone; icon?: typeof CircleCheck; className?: string }) {
  const { icon: I, className: c } = ICON[tone]
  const Icon = icon ?? I
  return <Icon className={cn("shrink-0", c, className)} aria-hidden="true" />
}

export function StatusBadge({ tone, icon, children }: { tone: Tone; icon?: typeof CircleCheck; children: React.ReactNode }) {
  return (
    <Badge variant="ghost" className="flex h-auto gap-1.5 rounded-none border-0 bg-transparent px-0 text-sm font-normal text-foreground hover:bg-transparent hover:text-foreground dark:hover:bg-transparent [&>svg]:size-3.5!">
      <StatusIcon tone={tone} icon={icon} className={BESIDE_TEXT} />
      {children}
    </Badge>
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

// A task's own shapes where the generic ones say too little: waiting for you is a hand, queued
// a clock.
const TASK_ICON: Partial<Record<TaskStatus, typeof CircleCheck>> = { review: Hand, queued: Clock }

export function TaskBadge({ status }: { status: TaskStatus }) {
  // Waiting for you is the one status that asks for something, so it alone sits on a pale amber
  // pill; -ml-2 keeps its hand in the column of the other statuses' icons.
  if (status === "review") return (
    <span className="-ml-2 inline-flex w-fit items-center gap-1.5 rounded-full bg-warning-soft px-2 py-0.5 text-sm text-warning">
      <Hand aria-hidden="true" className="size-3.5 shrink-0" />{STATUS_LABEL.review}
    </span>
  )
  return <StatusBadge tone={TASK_TONE[status]} icon={TASK_ICON[status]}>{STATUS_LABEL[status]}</StatusBadge>
}

export function TaskStatusIcon({ status, className }: { status: TaskStatus; className?: string }) {
  return <StatusIcon tone={TASK_TONE[status]} icon={TASK_ICON[status]} className={className} />
}

export function PageToolbar({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("flex flex-wrap items-center gap-2", className)}>{children}</div>
}
