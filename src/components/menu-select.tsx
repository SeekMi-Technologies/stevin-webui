// Shared adapter: shadcn Select for short choices, the Popover + Command combobox
// pattern for searchable long lists. Action menus remain DropdownMenu at their callers.
import * as React from "react"
import { ChevronDown } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { tr } from "@/i18n"

export type MenuOption = { value: string; label: React.ReactNode; icon?: React.ReactNode; disabled?: boolean; selected?: React.ReactNode; keywords?: string[] }
type Props = {
  value: string; onValueChange: (v: string) => void; options: MenuOption[]; label: string
  size?: "default" | "sm"; align?: "start" | "end"; disabled?: boolean
  className?: string; contentClassName?: string; id?: string; portalContainer?: HTMLElement | null; create?: (query: string) => React.ReactNode | null; searchable?: boolean; placeholder?: string
}
export function MenuSelect({ value, onValueChange, options, label, size = "default", align = "start", disabled, className, contentClassName, id, portalContainer, create, searchable, placeholder }: Props) {
  if (searchable || options.length > 10) return <SearchableChoice {...{ value, onValueChange, options, label, size, align, disabled, className, contentClassName, id, create, placeholder }} />
  const current = options.find((o) => o.value === value)
  return <Select value={value} onValueChange={onValueChange} disabled={disabled}>
    <SelectTrigger id={id} size={size} aria-label={label} className={cn("font-normal", className)}><SelectValue placeholder={label}>{current?.selected ?? current?.label}</SelectValue></SelectTrigger>
    <SelectContent align={align} position="popper" portalContainer={portalContainer} className={cn("max-h-72 w-max max-w-[calc(100vw-2rem)]", contentClassName)}>
      <SelectGroup>{options.map((option) => <SelectItem key={option.value} value={option.value} disabled={option.disabled} className="whitespace-nowrap">{option.icon}<span className="min-w-0 flex-1 truncate">{option.label}</span></SelectItem>)}</SelectGroup>
    </SelectContent>
  </Select>
}
function SearchableChoice({ value, onValueChange, options, label, size, align, disabled, className, contentClassName, id, create, placeholder }: Props) {
  const [open, setOpen] = React.useState(false)
  const [query, setQuery] = React.useState("")
  const current = options.find((o) => o.value === value)
  const display = current?.selected ?? current?.label
  const close = () => { setOpen(false); setQuery("") }
  const queryText = query.trim()
  const createNode = queryText && !options.some((option) => option.value === queryText) ? create?.(queryText) : null
  return <Popover open={open} onOpenChange={(next) => { setOpen(next); if (!next) setQuery("") }}>
    <PopoverTrigger asChild><Button id={id} variant="secondary" size={size} role="combobox" aria-expanded={open} aria-label={label} disabled={disabled} className={cn("justify-between font-normal text-foreground", className)}>
      <span className={cn("flex min-w-0 items-center gap-2 truncate", display === undefined && "text-muted-foreground")}>{current?.icon}{display ?? placeholder ?? label}</span><ChevronDown className="size-4 shrink-0 text-muted-foreground" />
    </Button></PopoverTrigger>
    <PopoverContent align={align} className={cn("w-64 min-w-(--radix-popover-trigger-width) max-w-[calc(100vw-2rem)] p-0", contentClassName)}>
      <Command>
        <CommandInput value={query} onValueChange={setQuery} placeholder={tr("搜索…")} aria-label={tr("搜索{0}", [label])} />
        <CommandList className="max-h-64">{!createNode && <CommandEmpty>{tr("没有找到。")}</CommandEmpty>}<CommandGroup>
          {options.map((option) => <CommandItem key={option.value} value={option.value} keywords={[...(option.keywords ?? []), ...(typeof option.label === "string" ? [option.label] : [])]} disabled={option.disabled} data-checked={option.value === value} onSelect={() => { onValueChange(option.value); close() }} className="whitespace-nowrap">
            {option.icon}<span className="min-w-0 flex-1 truncate">{option.label}</span>
          </CommandItem>)}
        </CommandGroup>{createNode !== null && createNode !== undefined && <CommandGroup forceMount><CommandItem forceMount value={`__create__${queryText}`} onSelect={() => { onValueChange(queryText); close() }}>{createNode}</CommandItem></CommandGroup>}</CommandList>
      </Command>
    </PopoverContent>
  </Popover>
}
