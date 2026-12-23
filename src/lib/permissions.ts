// GET /api/permissions (core console/routers/permissions.py read_matrix), its audit log, and the
// one write: PUT /api/permissions/{role}/{permission}.
import type { Role } from "@/lib/domain-labels"

export type CorePermissionRow = { id: string; group: string; scoped: boolean; select: boolean; prefix: string; choices: string[]; requires?: string[] }
export type PermissionsView = {
  roles: Role[]
  permissions: CorePermissionRow[]
  matrix: Record<Role, Record<string, string>>
  seeds: Record<Role, Record<string, string>>
  // Added with core #1081; older cores send none and the page falls back to ids.
  labels?: {
    permissions: Record<string, string>
    groups: Record<string, string>
    hints: Record<string, string>
    roles: Record<string, string>
    choices: Record<string, string>
  }
}
export type AuditEntry = {
  ts: string; actor: string; action: string; target: string; permission: string; before: string; after: string
  // Core's names for the two people, "" where it knows none (a role, a setting, someone removed).
  actor_name?: string; target_name?: string
}
// GET /api/permissions/audit?page=&limit=&q=&type=: one page, newest first, and how many match.
export type AuditPage = { entries: AuditEntry[]; total: number; page: number; limit: number }
export const AUDIT_PAGE_SIZE = 20
export const AUDIT_TYPES = ["grant", "member", "setting"] as const
