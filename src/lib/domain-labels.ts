import { tr } from "@/i18n"

export type TaskStatus = "running" | "review" | "done" | "failed" | "queued" | "cancelled"

export const STATUS_LABEL: Record<TaskStatus, string> = {
  running: tr("进行中"),
  review: tr("待审批"),
  done: tr("已完成"),
  failed: tr("失败"),
  queued: tr("排队中"),
  cancelled: tr("已取消"),
}

export type Role = "owner" | "admin" | "member" | "viewer"
export const ROLES: Role[] = ["owner", "admin", "member", "viewer"]
export const ROLE_LABEL: Record<Role, string> = {
  owner: tr("所有者"),
  admin: tr("管理员"),
  member: tr("成员|角色"),
  viewer: tr("访客"),
}

export type Task = {
  // A demo row's number, or core's task id.
  id: number | string
  title: string
  status: TaskStatus
  requester: string
  source: string
  day: string
  time: string
  duration: string
  model: string
  goal: string
  steps: string[]
  approval?: string
  approvalNote?: string
  affected?: string[]
  approveLabel?: string
  destructive?: boolean
  result?: string
  // A run of an automation: its id, for 查看自动化.
  automation?: number | string
  // Live only: why it failed, and what this viewer may decide (core's can_approve/can_reject).
  error?: string
  errorNote?: string
  canApprove?: boolean
  canReject?: boolean
  rememberLabel?: string
}

// A schedule is kept as fields, not as its sentence: the sentence (每周五 09:00) is drawn from
// them in the reader's language. Days are 1 (Monday) to 7 (Sunday).
export type Freq = "daily" | "weekdays" | "weekly" | "monthly"
export type Schedule = { freq: Freq; days: number[]; date: number; time: string }
export const DAY_LABEL = [tr("一"), tr("二"), tr("三"), tr("四"), tr("五"), tr("六"), tr("日")]
