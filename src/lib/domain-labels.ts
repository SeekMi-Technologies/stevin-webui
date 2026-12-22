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
