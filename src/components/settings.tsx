// A settings row, as the account page and an automation's 设置 draw them: the label and a line
// under it on the left, the control on the right; a short control (a status, a switch) stays
// beside its label even on a phone (`inline`), a field or a select drops under it there.
// SettingRows go in a FieldGroup with a hairline between rows (SETTING_ROWS), every row at least
// 56 tall whatever it holds (words, a badge, an avatar, a select); every select is SETTING_CONTROL
// wide, so the right edge lines up.
import type React from "react"

import { HelpTip } from "@/components/help-tip"
import { tr } from "@/i18n"
import { Field, FieldContent, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"

const SETTING_COMBO_ITEMS =
  "[&_[data-slot=command]]:rounded-2xl! [&_[data-slot=command]]:p-1.5 [&_[data-slot=command-input-wrapper]]:p-0 [&_[data-slot=command-input-wrapper]]:pb-1.5 [&_[data-slot=command-input-wrapper]_[data-slot=input-group]]:h-7! [&_[data-slot=command-group]]:p-0 [&_[data-slot=command-item]]:h-7 [&_[data-slot=command-item]]:rounded-lg [&_[data-slot=command-item]]:py-0 [&_[data-slot=command-item]]:px-2.5 [&_[data-slot=command-item][data-selected=true]]:bg-foreground/10"

export const SETTING_BUTTON = "h-7 rounded-lg px-2.5 text-sm font-normal hover:bg-foreground/12 hover:text-foreground"
export const SETTING_PRIMARY_BUTTON = "h-7 rounded-lg px-2.5 text-sm font-normal"
export const SETTING_GHOST_BUTTON = "h-7 rounded-lg px-2.5 text-sm font-normal hover:bg-foreground/10"
export const SETTING_ICON_BUTTON = "size-7 rounded-lg text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
export const SETTING_INPUT = "h-7 rounded-lg border-transparent bg-secondary text-sm leading-5 focus-visible:border-info-border focus-visible:bg-background focus-visible:ring-0"
export const SETTING_BADGE = "h-5 rounded-full px-2 text-[11px] font-medium"
export const SETTING_TOKENS = "[--border:rgb(31_30_29/.07)] [--muted-foreground:#8c8b85] [--text-secondary:#5c5b57] dark:[--border:rgb(222_220_209/.09)] dark:[--muted-foreground:#8e8c84] dark:[--text-secondary:#a8a69e]"
export const SETTING_CONTROL = "h-7! w-fit max-w-full rounded-lg border-transparent bg-transparent py-0 px-2.5 text-sm font-normal text-foreground hover:bg-foreground/10 data-[state=open]:bg-foreground/10 aria-expanded:bg-foreground/10"
export const SETTING_MENU = `rounded-2xl p-1.5 shadow-lg [&_[data-slot=select-group]]:p-0 [&_[data-slot=select-item]]:h-7 [&_[data-slot=select-item]]:rounded-lg [&_[data-slot=select-item]]:py-0 [&_[data-slot=select-item]]:pl-2.5 [&_[data-slot=select-item]]:pr-9 [&_[data-slot=select-item][data-highlighted]]:bg-foreground/10 ${SETTING_COMBO_ITEMS}`
export const SETTING_COMBO_MENU = `w-auto max-w-[calc(100vw-2rem)] rounded-2xl overflow-hidden shadow-lg ${SETTING_COMBO_ITEMS}`
export const SETTING_ROWS = "gap-0 divide-y divide-border *:min-h-12 *:py-2"

export function SettingRow({ label, description, hint, htmlFor, inline, error, children }: { label: string; description?: React.ReactNode; hint?: string; htmlFor?: string; inline?: boolean; error?: string; children: React.ReactNode }) {
  return (
    <Field data-invalid={!!error || undefined} orientation={inline ? "horizontal" : "responsive"} className="gap-3 has-[>[data-slot=field-content]]:items-center @md/field-group:has-[>[data-slot=field-content]]:items-center">
      <FieldContent>
        <div className="flex items-center gap-1">
          <FieldLabel htmlFor={htmlFor}>{label}</FieldLabel>
          {hint && <HelpTip size="icon-xs" label={tr("关于「{0}」", [label])} side="top" contentClassName="w-max max-w-96 px-3 py-2 text-left leading-5 whitespace-normal">{hint}</HelpTip>}
        </div>
        {description && <FieldDescription id={htmlFor ? `${htmlFor}-description` : undefined} className="text-[13px] leading-5">{description}</FieldDescription>}
        {error && <FieldError id={htmlFor ? `${htmlFor}-error` : undefined} className="text-xs">{error}</FieldError>}
      </FieldContent>
      <div className="flex shrink-0 items-center gap-3">{children}</div>
    </Field>
  )
}
