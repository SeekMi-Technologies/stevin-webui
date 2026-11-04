// A settings row, as the account page and an automation's 设置 draw them: the label and a line
// under it on the left, the control on the right; a short control (a status, a switch) stays
// beside its label even on a phone (`inline`), a field or a select drops under it there.
// SettingRows go in a FieldGroup with a hairline between rows (SETTING_ROWS); every select is
// SETTING_CONTROL wide, so the right edge of a card lines up.
import type React from "react"

import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field"

export const SETTING_CONTROL = "w-full sm:w-60"
export const SETTING_ROWS = "gap-0 divide-y *:py-4 *:first:pt-1 *:last:pb-0"

export function SettingRow({ label, description, htmlFor, inline, children }: { label: string; description?: React.ReactNode; htmlFor?: string; inline?: boolean; children: React.ReactNode }) {
  return (
    <Field orientation={inline ? "horizontal" : "responsive"} className="gap-3 has-[>[data-slot=field-content]]:items-center @md/field-group:has-[>[data-slot=field-content]]:items-center">
      <FieldContent>
        <FieldLabel htmlFor={htmlFor}>{label}</FieldLabel>
        {description && <FieldDescription className="text-xs">{description}</FieldDescription>}
      </FieldContent>
      <div className="flex shrink-0 items-center gap-3">{children}</div>
    </Field>
  )
}
