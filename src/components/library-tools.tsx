import * as React from "react"
import { createPortal } from "react-dom"
import { Check, ChevronDown, ListTodo, Mic, Search, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { Kbd, KbdGroup } from "@/components/ui/kbd"
import { tr } from "@/i18n"
import { cn } from "@/lib/utils"
import { navigate } from "@/lib/router"
import { useSession } from "@/session"

// A Library tab's filters and New sit at the right of the tab line.
export const LibraryToolsSlot = React.createContext<HTMLElement | null>(null)
export function LibraryTools({ children }: { children: React.ReactNode }) {
  const slot = React.useContext(LibraryToolsSlot)
  return slot ? createPortal(children, slot) : null
}

// A filter as a word and a chevron; the trigger names the choice, or the filter at its default.
export function FilterMenu<T extends string>({ label, value, options, onValueChange }: {
  label: string
  value: T
  options: { value: T; label: string; short?: string }[]
  onValueChange: (value: T) => void
}) {
  const current = options.find((o) => o.value === value) ?? options[0]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" aria-label={label} className="gap-1 px-2.5 font-normal data-[state=open]:bg-accent">
          {current.short ?? current.label}<ChevronDown className="text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        {options.map((o) => (
          <DropdownMenuItem key={o.value} onSelect={() => onValueChange(o.value)} className="gap-6">
            <span className="flex-1">{o.label}</span>
            <Check className={cn("ml-auto", o.value !== current.value && "invisible")} />
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform)

export function LibrarySearch({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const ref = React.useRef<HTMLInputElement>(null)
  React.useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!(MAC ? e.metaKey : e.ctrlKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== "f") return
      if (e.target instanceof HTMLElement && e.target.closest('[role="dialog"], [role="alertdialog"]')) return
      e.preventDefault()
      ref.current?.focus()
      ref.current?.select()
    }
    window.addEventListener("keydown", on)
    return () => window.removeEventListener("keydown", on)
  }, [])
  return (
    <InputGroup className="w-64 rounded-lg border-transparent bg-secondary has-[[data-slot=input-group-control]:focus-visible]:border-info-border has-[[data-slot=input-group-control]:focus-visible]:bg-background has-[[data-slot=input-group-control]:focus-visible]:ring-0 max-sm:w-40">
      <InputGroupAddon><Search /></InputGroupAddon>
      <InputGroupInput ref={ref} value={value} onChange={(e) => onChange(e.target.value)} placeholder={tr("搜索")} aria-label={tr("搜索")}
        onKeyDown={(e) => { if (e.key === "Escape") { onChange(""); ref.current?.blur() } }} />
      <InputGroupAddon align="inline-end">
        {value
          ? <InputGroupButton size="icon-xs" aria-label={tr("关闭搜索")} onClick={() => { onChange(""); ref.current?.focus() }}><X /></InputGroupButton>
          : <KbdGroup className="max-sm:hidden"><Kbd>{MAC ? "⌘" : "Ctrl"}</Kbd><Kbd>F</Kbd></KbdGroup>}
      </InputGroupAddon>
    </InputGroup>
  )
}

// What New makes, of what this person may start.
export function LibraryNew() {
  const { visible } = useSession()
  const items = [
    ...(visible("new") ? [{ label: tr("新建任务"), icon: ListTodo, run: () => navigate("new") }] : []),
    ...(visible("live") ? [{ label: tr("开始通话"), icon: Mic, run: () => navigate("live") }] : []),
  ]
  if (!items.length) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button className="gap-1">{tr("新建|对话")}<ChevronDown /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        {items.map(({ label, icon: Icon, run }) => <DropdownMenuItem key={label} onSelect={run}><Icon />{label}</DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
