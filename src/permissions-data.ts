// Generated content is kept verbatim; only the UI rendering is owned by this preview.
import schema from '@/permissions-schema.json'
import { lang } from '@/i18n'
import type { Role } from '@/data'

// Core also has ladders of its own (autonomy: ask … auto), so a value is any string.
export type PermissionValue = 'allow' | 'deny' | 'none' | 'own' | 'all' | (string & {})
export type PermissionRow = {
  id: string; label: string; description: string; scopeHint?: string; scoped: boolean
  choices: PermissionValue[]; v: Record<Role, PermissionValue>
  // Live: where this row's option labels live in core's catalog (scope. or autonomy.).
  prefix?: string
}
const brand = (s: string) => s.replace(/\bOla\b/g, "Stevin")
export const PERMISSION_ROLE_LABEL = Object.fromEntries(Object.entries(schema.roles).map(([key, text]) => [key, text[lang]])) as Record<Role, string>
export const PERMISSION_VALUE_LABEL = Object.fromEntries(Object.entries(schema.values).map(([key, text]) => [key, text[lang]])) as Record<PermissionValue, string>
export const permissionGroups = schema.sections.map((section) => ({
  id: section.id, title: brand(section.label[lang]),
  rows: section.permissions.map((row): PermissionRow => ({
    id: row.id, label: brand(row.label[lang]), description: brand(row.description[lang]),
    scopeHint: row.scopeHint ? brand(row.scopeHint[lang]) : undefined, scoped: row.scoped,
    choices: row.choices as PermissionValue[], v: { ...row.seed } as Record<Role, PermissionValue>,
  })),
}))
