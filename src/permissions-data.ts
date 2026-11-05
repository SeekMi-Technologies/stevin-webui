// Generated content is kept verbatim; only the UI rendering is owned by this preview.
import schema from '@/permissions-schema.json'
import { lang } from '@/i18n'
import type { Role } from '@/data'

export type PermissionValue = 'allow' | 'deny' | 'none' | 'own' | 'all'
export type PermissionRow = {
  id: string; label: string; description: string; scopeHint?: string; scoped: boolean
  choices: PermissionValue[]; v: Record<Role, PermissionValue>
}
export const PERMISSION_ROLE_LABEL = Object.fromEntries(Object.entries(schema.roles).map(([key, text]) => [key, text[lang]])) as Record<Role, string>
export const PERMISSION_VALUE_LABEL = Object.fromEntries(Object.entries(schema.values).map(([key, text]) => [key, text[lang]])) as Record<PermissionValue, string>
export const permissionGroups = schema.sections.map((section) => ({
  id: section.id, title: section.label[lang],
  rows: section.permissions.map((row): PermissionRow => ({
    id: row.id, label: row.label[lang], description: row.description[lang],
    scopeHint: row.scopeHint?.[lang], scoped: row.scoped,
    choices: row.choices as PermissionValue[], v: { ...row.seed } as Record<Role, PermissionValue>,
  })),
}))
