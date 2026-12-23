// The generated snapshot supplies permissions and defaults; WebUI owns the plugin wording.
import schema from '@/permissions-schema.json'
import { lang, tr } from '@/i18n'
import { brand } from '@/lib/utils'
import type { Role } from '@/lib/domain-labels'

// Core also has ladders of its own (autonomy: ask … auto), so a value is any string.
export type PermissionValue = 'allow' | 'deny' | 'none' | 'own' | 'all' | (string & {})
export type PermissionRow = {
  id: string; label: string; description: string; scopeHint?: string; scoped: boolean
  choices: PermissionValue[]; v: Record<Role, PermissionValue>
  // Live: where this row's option labels live in core's catalog (scope. or autonomy.).
  prefix?: string
  requires?: string[]
}
export const PERMISSION_ROLE_LABEL = Object.fromEntries(Object.entries(schema.roles).map(([key, text]) => [key, text[lang]])) as Record<Role, string>
export const PERMISSION_VALUE_LABEL = Object.fromEntries(Object.entries(schema.values).map(([key, text]) => [key, text[lang]])) as Record<PermissionValue, string>
const pluginPermissionDescriptions: Record<string, string> = {
  'integrations:read': tr('已连接的插件及其详情。'),
  'integrations:write': tr('连接、断开和配置插件。'),
  'tools:read': tr('查看 Stevin 在插件中可以使用的工具。'),
}
export const permissionGroups = schema.sections.map((section) => ({
  id: section.id, title: section.id === 'integrations' ? tr('插件') : brand(section.label[lang]),
  rows: section.permissions.map((row): PermissionRow => ({
    id: row.id,
    label: row.id === 'integrations:read' ? tr('查看插件') : brand(row.label[lang]),
    description: pluginPermissionDescriptions[row.id] ?? brand(row.description[lang]),
    scopeHint: row.scopeHint ? brand(row.scopeHint[lang]) : undefined, scoped: row.scoped,
    choices: row.choices as PermissionValue[], v: { ...row.seed } as Record<Role, PermissionValue>,
  })),
}))
