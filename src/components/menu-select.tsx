// Every dropdown in the console: shadcn's DropdownMenu, the same menu as a row's ⋯. The trigger
// is an outline button (the value, then ⌄ at the far end); the menu is at least the trigger's
// width, and each option has a ✓ column on the left, filled for the chosen one. A long list
// (24 hours) scrolls inside the menu. It replaces shadcn's Select everywhere.
import * as React from "react"
import { Check, ChevronDown } from "lucide-react"

import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"

export type MenuOption = { value: string; label: React.ReactNode; icon?: React.ReactNode; disabled?: boolean }

export function MenuSelect({ value, onValueChange, options, label, size = "default", align = "start", disabled, className, contentClassName, id }: {
  value: string
  onValueChange: (v: string) => void
  options: MenuOption[]
  label: string
  size?: "default" | "sm"
  align?: "start" | "end"
  disabled?: boolean
  className?: string
  contentClassName?: string
  id?: string
}) {
  const cur = options.find((o) => o.value === value)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button id={id} variant="outline" size={size} aria-label={label} disabled={disabled}
          className={cn("justify-between gap-2 font-normal data-[state=open]:bg-accent [&_svg]:text-muted-foreground", className)}>
          <span className="flex min-w-0 items-center gap-2 truncate">{cur?.icon}{cur?.label}</span>
          <ChevronDown />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} className={cn("max-h-72", contentClassName)}>
        {options.map((o) => {
          const on = o.value === value
          return (
            <DropdownMenuItem key={o.value} role="menuitemradio" aria-checked={on} disabled={o.disabled} onSelect={() => onValueChange(o.value)} className="gap-2">
              <Check className={cn("size-4", !on && "invisible")} />
              {o.icon}{o.label}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
