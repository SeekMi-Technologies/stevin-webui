// Shared adapter: shadcn Select for short choices, the Popover + Command combobox
// pattern for searchable long lists. Action menus remain DropdownMenu at their callers.
import * as React from "react"
import { Check, ChevronsUpDown } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { tr } from "@/i18n"

export type MenuOption = { value: string; label: React.ReactNode; icon?: React.ReactNode; disabled?: boolean }
type Props = {
  value: string; onValueChange: (v: string) => void; options: MenuOption[]; label: string
  size?: "default" | "sm"; align?: "start" | "end"; disabled?: boolean
  className?: string; contentClassName?: string; id?: string
}
export function MenuSelect({ value, onValueChange, options, label, size = "default", align = "start", disabled, className, contentClassName, id }: Props) {
  if (options.length > 10) return <SearchableChoice {...{ value, onValueChange, options, label, size, align, disabled, className, contentClassName, id }} />
  return <Select value={value} onValueChange={onValueChange} disabled={disabled}>
    <SelectTrigger id={id} size={size} aria-label={label} className={cn("font-normal", className)}><SelectValue placeholder={label} /></SelectTrigger>
    <SelectContent align={align} position="popper" className={cn("max-h-72", contentClassName)}>
      <SelectGroup>{options.map((option) => <SelectItem key={option.value} value={option.value} disabled={option.disabled}>{option.icon}{option.label}</SelectItem>)}</SelectGroup>
    </SelectContent>
  </Select>
}
function SearchableChoice({ value, onValueChange, options, label, size, align, disabled, className, contentClassName, id }: Props) {
  const [open, setOpen] = React.useState(false)
  const current = options.find((o) => o.value === value)
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild><Button id={id} variant="outline" size={size} role="combobox" aria-expanded={open} aria-label={label} disabled={disabled} className={cn("justify-between font-normal", className)}>
      <span className="flex min-w-0 items-center gap-2 truncate">{current?.icon}{current?.label ?? label}</span><ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
    </Button></PopoverTrigger>
    <PopoverContent align={align} className={cn("w-64 min-w-(--radix-popover-trigger-width) p-0", contentClassName)}>
      <Command>
        <CommandInput placeholder={tr("搜索…")} aria-label={tr("搜索{0}", [label])} />
        <CommandList className="max-h-64"><CommandEmpty>{tr("没有找到。")}</CommandEmpty><CommandGroup>
          {options.map((option) => <CommandItem key={option.value} value={option.value} keywords={typeof option.label === "string" ? [option.label] : []} disabled={option.disabled} onSelect={() => { onValueChange(option.value); setOpen(false) }}>
            <Check className={cn("size-4", option.value !== value && "invisible")} />{option.icon}{option.label}
          </CommandItem>)}
        </CommandGroup></CommandList>
      </Command>
    </PopoverContent>
  </Popover>
}
