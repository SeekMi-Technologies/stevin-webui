// A settings row, as the account page and an automation's 设置 draw them: the label and a line
// under it on the left, the control on the right; a short control (a status, a switch) stays
// beside its label even on a phone (`inline`), a field or a select drops under it there.
// SettingRows go in a FieldGroup with a hairline between rows (SETTING_ROWS), every row at least
// 56 tall whatever it holds (words, a badge, an avatar, a select); every select is SETTING_CONTROL
// wide, so the right edge lines up.
import type React from "react"
import { CircleHelp } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { tr } from "@/i18n"
import { Field, FieldContent, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"

export const SETTING_CONTROL = "w-full sm:w-60"
export const SETTING_ROWS = "gap-0 divide-y *:min-h-14 *:py-2.5"

export function SettingRow({ label, description, hint, htmlFor, inline, error, children }: { label: string; description?: React.ReactNode; hint?: string; htmlFor?: string; inline?: boolean; error?: string; children: React.ReactNode }) {
  return (
    <Field data-invalid={!!error || undefined} orientation={inline ? "horizontal" : "responsive"} className="gap-3 has-[>[data-slot=field-content]]:items-center @md/field-group:has-[>[data-slot=field-content]]:items-center">
      <FieldContent>
        <div className="flex items-center gap-1">
          <FieldLabel htmlFor={htmlFor}>{label}</FieldLabel>
          {hint && <Tooltip>
            <TooltipTrigger asChild><Button variant="ghost" size="icon-xs" aria-label={tr("关于「{0}」", [label])} className="shrink-0 text-muted-foreground"><CircleHelp className="size-3.5" /></Button></TooltipTrigger>
            <TooltipContent side="top" className="w-max max-w-96 px-3 py-2 text-left leading-5 whitespace-normal">{hint}</TooltipContent>
          </Tooltip>}
        </div>
        {description && <FieldDescription id={htmlFor ? `${htmlFor}-description` : undefined} className="text-xs">{description}</FieldDescription>}
        {error && <FieldError id={htmlFor ? `${htmlFor}-error` : undefined} className="text-xs">{error}</FieldError>}
      </FieldContent>
      <div className="flex shrink-0 items-center gap-3">{children}</div>
    </Field>
  )
}
