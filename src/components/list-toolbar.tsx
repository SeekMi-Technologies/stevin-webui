// The bar above a list: search, sort and filters.
import { MenuSelect } from "@/components/menu-select"
import { useUrlState } from "@/lib/url-state"
import { TopBar } from "@/components/top-bar"
import * as React from "react"
import { ArrowUpDown, ListFilter, Search, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Kbd } from "@/components/ui/kbd"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { cn } from "@/lib/utils"
import { tr } from "@/i18n"
import { typingTarget } from "@/lib/shortcuts"

// A list's own buttons (search, filter, sort, 新建…): always anchored in the top PageHeader bar
// so primary actions and search stay in a consistent visual position across every list page.
export function ListActions({ children }: { children: React.ReactNode; titleRow?: boolean }) {
  return <TopBar slot="actions"><div className="flex min-w-0 flex-1 items-center justify-end gap-1 [&_[data-slot=input-group]]:min-w-0 [&_[data-slot=input-group]]:shrink max-sm:has-[[data-slot=input-group]]:[&>*:not(:has([data-slot=input-group]))]:hidden">{children}</div></TopBar>
}

// The segments' line and a segment's count. Beside an open sidebar (an iPad held sideways) the
// open search does not fit on that line: rather than break in two, the field gives way and the
// segments that are not chosen drop their counts until the search closes.
export const LIST_BAR = "group/bar flex flex-wrap items-center gap-2 has-[[data-slot=input-group]]:flex-nowrap has-[[data-slot=input-group]]:[&>[data-slot=tabs]]:shrink-0"
export const LIST_COUNT = "text-muted-foreground tabular-nums @max-[52rem]:group-has-[[data-slot=input-group]]/bar:[[data-state=inactive]_&]:hidden"

// The bar over a list page: the segmented filter with a count on each segment at the left; at
// the right: icon buttons (ListSearch, ListFilterMenu, ListSort),
// then the page's own buttons.
export function ListToolbar({ tabs, value, onValueChange, children, loading }: {
  tabs?: { value: string; label: string; count: number }[]
  // While core answers, the counts are left out: a 0 would read as an empty list.
  loading?: boolean
  value?: string
  onValueChange?: (v: string) => void
  children?: React.ReactNode
}) {
  // A segment from a stale or hand-edited address that this list does not have: open the first.
  // Not while core answers: the segments it decides are not known yet, and the address must hold.
  const known = loading || !tabs || tabs.some((t) => t.value === value)
  React.useEffect(() => { if (!known && tabs?.[0]) onValueChange?.(tabs[0].value) }, [known, onValueChange, tabs])
  const segmentGroup = (items: { value: string; label: string; count: number }[], selected: string, change: (v: string) => void, hideCounts: boolean) => (
    // More than three segments do not fit a phone as they are: there they span the line, set
    // smaller, and only the chosen one keeps its count (as 活动's).
    <Tabs value={selected} onValueChange={change} className={cn(items.length > 3 && "min-w-0 max-sm:w-full")}>
      <TabsList className={cn(items.length > 3 && "max-w-full justify-start overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden")}>
        {items.map((t) => <TabsTrigger key={t.value} value={t.value} aria-controls={undefined} className={cn("gap-1.5 px-3", items.length > 3 && "max-sm:gap-1 max-sm:px-1.5 max-sm:text-xs")}>{t.label}{!hideCounts && <span className={cn(LIST_COUNT, items.length > 3 && "max-sm:[[data-state=inactive]_&]:hidden")}>{t.count}</span>}</TabsTrigger>)}
      </TabsList>
    </Tabs>
  )
  if (!tabs?.length) return children ? <ListActions titleRow>{children}</ListActions> : null
  return (
    <div className="@container">
    <div className={LIST_BAR}>
      {value !== undefined && onValueChange && segmentGroup(tabs, value, onValueChange, !!loading)}
      {children && <ListActions>{children}</ListActions>}
    </div>
    </div>
  )
}

// Search, filter and sort on a list page: ghost icon buttons with a tooltip.
// useListTools keeps the query and the order and gives back the rows to show.
export type SortOption<T> = { value: string; label: string; compare?: (a: T, b: T) => number }
// The query and the order alone, for a list core searches and sorts: `term` is the query a
// moment after the typing stops, so a request goes out per pause and not per key.
// Core refuses a search past 200 characters (code points) with 422; a pasted or linked longer
// one is cut to that, so the list still answers.
export const SEARCH_MAX = 200
export const clampSearch = (q: string) => [...q].length > SEARCH_MAX ? [...q].slice(0, SEARCH_MAX).join("") : q
export function useListQuery(sorts: readonly { value: string }[]) {
  const [q, setQ] = useUrlState("q", "")
  const [stored, setSort] = useUrlState("sort", sorts[0].value)
  const sort = sorts.some((o) => o.value === stored) ? stored : sorts[0].value
  const typed = clampSearch(q.trim())
  const [settled, setSettled] = React.useState(typed)
  React.useEffect(() => {
    if (!typed) return
    const timer = window.setTimeout(() => setSettled(typed), 250)
    return () => window.clearTimeout(timer)
  }, [typed])
  const term = typed ? settled : ""
  return { q, setQ, sort, setSort, term, key: `${term}|${sort}`, searching: !!typed, settling: term !== typed }
}
export function useListTools<T>(rows: T[], text: (r: T) => string, sorts: SortOption<T>[]) {
  const [q, setQ] = useUrlState("q", "")
  const [stored, setSort] = useUrlState("sort", sorts[0].value)
  const sort = sorts.some((o) => o.value === stored) ? stored : sorts[0].value
  const s = q.trim().toLowerCase()
  let out = s ? rows.filter((r) => text(r).toLowerCase().includes(s)) : rows
  const compare = sorts.find((o) => o.value === sort)?.compare
  if (compare) out = [...out].sort(compare)
  return { q, setQ, sort, setSort, rows: out, key: `${s}|${sort}`, searching: !!s }
}
// The two orders every list offers: as it comes (newest first), and by name.
export const byName = <T,>(name: (r: T) => string): SortOption<T>[] => [
  { value: "recent", label: tr("最近") },
  { value: "name", label: tr("名称"), compare: (a, b) => name(a).localeCompare(name(b), "zh-CN") },
]

export const IconTip = ({ label, kbd, children }: { label: string; kbd?: string[]; children: React.ReactNode }) => (
  <Tooltip>
    <TooltipTrigger asChild>{children}</TooltipTrigger>
    <TooltipContent className="flex items-center gap-2">{label}{kbd?.map((k) => <Kbd key={k}>{k}</Kbd>)}</TooltipContent>
  </Tooltip>
)

// 🔍: a ghost icon button (/ too, outside a field; ⌘F stays the browser's find); pressed, an
// input in its place, ✕ or Esc to close.
export function ListSearch({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const [open, setOpen] = React.useState(false)
  const ref = React.useRef<HTMLInputElement>(null)
  React.useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (
        e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey
        || typingTarget(e.target)
        || (e.target instanceof HTMLElement && e.target.closest('[role="dialog"], [role="alertdialog"]'))
      ) return
      e.preventDefault(); setOpen(true); setTimeout(() => ref.current?.focus())
    }
    window.addEventListener("keydown", on)
    return () => window.removeEventListener("keydown", on)
  }, [])
  const close = () => { onChange(""); setOpen(false) }
  if (!open && !value) return (
    <IconTip label={label} kbd={["/"]}>
      <Button variant="ghost" size="icon" aria-label={label} onClick={() => { setOpen(true); setTimeout(() => ref.current?.focus()) }}><Search /></Button>
    </IconTip>
  )
  return (
    <InputGroup className="w-56 rounded-lg border-transparent bg-secondary has-[[data-slot=input-group-control]:focus-visible]:border-info-border has-[[data-slot=input-group-control]:focus-visible]:bg-background has-[[data-slot=input-group-control]:focus-visible]:ring-0 max-sm:w-36">
      <InputGroupAddon><Search /></InputGroupAddon>
      <InputGroupInput ref={ref} autoFocus value={value} onChange={(e) => onChange(e.target.value)} placeholder={label} aria-label={label}
        onKeyDown={(e) => { if (e.key === "Escape") close() }} onBlur={() => { if (!value) setOpen(false) }} />
      <InputGroupAddon align="inline-end"><InputGroupButton size="icon-xs" aria-label={tr("关闭搜索")} onClick={close}><X /></InputGroupButton></InputGroupAddon>
    </InputGroup>
  )
}

// The icon buttons sit together (no gap between their hover boxes); the page's own buttons follow
// after the toolbar's usual gap.
// On a phone the open search field needs the room: it keeps the two icons after it (filter, sort)
// and the rest wait until it closes, as the page's own button does.
export function ListIcons({ children }: { children: React.ReactNode }) {
  return <div className="flex min-w-0 items-center gap-0 max-sm:has-[[data-slot=input-group]]:[&>*:nth-child(n+4)]:hidden">{children}</div>
}

export function useMainPortalContainer() {
  const [portalContainer] = React.useState<HTMLElement | null>(() => typeof document === "undefined" ? null : document.querySelector("main"))
  return portalContainer
}

// A menu of choices behind an icon (the filter funnel, the sort arrows); a dot on the filter
// while it narrows the list.
function IconMenu({ icon, label, tooltip = label, value, onValueChange, options, active }: {
  icon: React.ReactNode; label: string; tooltip?: string; value: string; onValueChange: (v: string) => void; options: { value: string; label: string }[]; active?: boolean
}) {
  const portalContainer = useMainPortalContainer()
  return (
    <DropdownMenu>
      <IconTip label={tooltip}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={label} className="relative data-[state=open]:bg-foreground/10">
            {icon}{active && <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-foreground" />}
          </Button>
        </DropdownMenuTrigger>
      </IconTip>
      <DropdownMenuContent align="end" portalContainer={portalContainer} className="min-w-40 w-max max-w-[calc(100vw-2rem)]">
        <DropdownMenuRadioGroup value={value} onValueChange={onValueChange}>
          {options.map((o) => <DropdownMenuRadioItem key={o.value} value={o.value} className="whitespace-nowrap"><span className="min-w-0 flex-1 truncate">{o.label}</span></DropdownMenuRadioItem>)}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
export function ListFilterMenu({ value, onValueChange, all, options, label }: { value: string; onValueChange: (v: string) => void; all: string; options: { value: string; label: string }[]; label: string }) {
  return <IconMenu icon={<ListFilter />} label={label} tooltip={tr("筛选")} value={value} onValueChange={onValueChange} options={[{ value: "all", label: all }, ...options]} active={value !== "all"} />
}

type ListFilterSortOption = { value: string; label: string; count?: number }
type ListFilterSortMenu = {
  label: string
  values: string[]
  options: ListFilterSortOption[]
  onValuesChange: (values: string[]) => void
  isDefault: boolean
  // A line under the options, e.g. that the list was cut short.
  note?: string
}
type ListFilterSortSort = { label: string; value: string; options: { value: string; label: string }[]; onValueChange: (value: string) => void }

export function ListFilterSort({ label, sort, menus, toggles = [], onClear }: {
  label?: string
  sort?: ListFilterSortSort
  menus: ListFilterSortMenu[]
  toggles?: { label: string; count?: number; checked: boolean; onCheckedChange: (v: boolean) => void }[]
  onClear?: () => void
}) {
  const accessibleLabel = label ?? tr("筛选和排序")
  const portalContainer = useMainPortalContainer()
  const active = menus.some((menu) => !menu.isDefault) || toggles.some((toggle) => toggle.checked)
  const [alignOffset, setAlignOffset] = React.useState(0)
  const [openFilterMenu, setOpenFilterMenu] = React.useState<string | null>(null)
  const updateAlignOffset = (trigger: HTMLButtonElement) => {
    const triggerRight = trigger.getBoundingClientRect().right
    const rightGap = window.innerWidth - triggerRight
    const leftSpace = triggerRight - 224
    setAlignOffset(rightGap > 0 && rightGap < 176 && leftSpace < 176 ? -rightGap : 0)
  }
  return (
    <DropdownMenu>
      <IconTip label={accessibleLabel}>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label={accessibleLabel}
            onPointerDown={(event) => updateAlignOffset(event.currentTarget)}
            onKeyDown={(event) => {
              if (["Enter", " ", "ArrowDown"].includes(event.key)) updateAlignOffset(event.currentTarget)
            }}
            className={cn("relative data-[state=open]:bg-foreground/10", active && "bg-foreground/10")}
          >
            <ListFilter />
          </Button>
        </DropdownMenuTrigger>
      </IconTip>
      <DropdownMenuContent align="end" alignOffset={alignOffset} portalContainer={portalContainer} className="min-w-56 w-max max-w-[calc(100vw-2rem)] max-sm:min-w-48">
        {sort && (
          <>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger className="whitespace-nowrap">
                <span className="min-w-0 flex-1 truncate">{sort.label}</span>
                <span className="ml-auto min-w-0 max-w-[45%] truncate text-muted-foreground">
                  {sort.options.find((option) => option.value === sort.value)?.label ?? sort.value}
                </span>
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent sideOffset={4} collisionPadding={8} className="min-w-40 w-max max-w-[calc(100vw-2rem)]">
                <DropdownMenuRadioGroup value={sort.value} onValueChange={sort.onValueChange}>
                  {sort.options.map((option) => (
                    <DropdownMenuRadioItem key={option.value} value={option.value} className="whitespace-nowrap data-[state=checked]:bg-foreground/10 [&_[data-slot=dropdown-menu-radio-item-indicator]]:text-foreground">
                      <span className="min-w-0 flex-1 truncate">{option.label}</span>
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSeparator />
          </>
        )}
        {menus.map((menu) => (
          <DropdownMenuSub
            key={menu.label}
            open={openFilterMenu === menu.label}
            onOpenChange={(open) => setOpenFilterMenu((current) => open ? menu.label : current === menu.label ? null : current)}
          >
            <DropdownMenuSubTrigger className="whitespace-nowrap">
              <span className="min-w-0 flex-1 truncate">{menu.label}</span>
              <span className="ml-auto min-w-0 max-w-[45%] truncate text-muted-foreground">
                {menu.values.length === 0
                  ? tr("全部|筛选")
                  : menu.values.length === 1
                    ? menu.options.find((option) => option.value === menu.values[0])?.label ?? menu.values[0]
                    : tr("已选 {0} 项|筛选", [menu.values.length])}
              </span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent sideOffset={4} collisionPadding={8} className="min-w-40 w-max max-w-[calc(100vw-2rem)]">
              {menu.options.map((option) => (
                <DropdownMenuCheckboxItem
                  key={option.value}
                  indicatorSide="left"
                  checked={menu.values.includes(option.value)}
                  onCheckedChange={(checked) => menu.onValuesChange(checked ? [...menu.values, option.value] : menu.values.filter((value) => value !== option.value))}
                  onSelect={(event) => { event.preventDefault(); setOpenFilterMenu(menu.label) }}
                  className="whitespace-nowrap"
                >
                  <span className="min-w-0 flex-1 truncate">{option.label}</span>
                  {option.count !== undefined && <span className="ml-auto tabular-nums text-muted-foreground">{option.count}</span>}
                </DropdownMenuCheckboxItem>
              ))}
              {menu.note && (
                <>
                  <DropdownMenuSeparator />
                  <p className="max-w-64 px-2 py-1.5 text-xs text-muted-foreground">{menu.note}</p>
                </>
              )}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        ))}
        {menus.length > 0 && toggles.length > 0 && <DropdownMenuSeparator />}
        {toggles.map((toggle) => (
          <DropdownMenuCheckboxItem
            key={toggle.label}
            checked={toggle.checked}
            onCheckedChange={toggle.onCheckedChange}
            onSelect={(event) => event.preventDefault()}
            className="whitespace-nowrap"
          >
            <span className="min-w-0 flex-1 truncate">{toggle.label}</span>
            {toggle.count !== undefined && <span className="ml-auto tabular-nums text-muted-foreground">{toggle.count}</span>}
          </DropdownMenuCheckboxItem>
        ))}
        {active && onClear && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => onClear()} className="whitespace-nowrap">{tr("清除筛选")}</DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
// Visible, removable conditions supplement the compact filter menu.
export function filterChips(
  menus: ListFilterSortMenu[],
  toggles: { label: string; checked: boolean; onCheckedChange: (v: boolean) => void }[] = [],
): { key: string; label: string; onClear: () => void }[] {
  const items: { key: string; label: string; onClear: () => void }[] = []
  for (const menu of menus) {
    if (menu.isDefault) continue
    for (const val of menu.values) {
      const optLabel = menu.options.find((o) => o.value === val)?.label ?? val
      items.push({
        key: `${menu.label}:${val}`,
        label: `${menu.label} · ${optLabel}`,
        onClear: () => menu.onValuesChange(menu.values.filter((v) => v !== val)),
      })
    }
  }
  for (const toggle of toggles) {
    if (!toggle.checked) continue
    items.push({
      key: `toggle:${toggle.label}`,
      label: toggle.label,
      onClear: () => toggle.onCheckedChange(false),
    })
  }
  return items
}

export function ActiveFilters({
  items,
  onClearAll,
  className,
}: {
  items: { key?: string; label: string; onClear: () => void }[]
  onClearAll?: () => void
  className?: string
}) {
  if (!items.length) return null
  return (
    <div role="group" aria-label={tr("当前筛选")} className={cn("flex flex-wrap items-center gap-1.5 text-xs", className)}>
      <ListFilter className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      {items.map((item) => (
        <span
          key={item.key ?? item.label}
          className="inline-flex h-6 max-w-full items-center gap-1 rounded-full bg-secondary pl-2.5 pr-1 text-xs font-normal text-secondary-foreground"
        >
          <span className="truncate">{item.label}</span>
          <button
            type="button"
            aria-label={tr("清除筛选：{0}", [item.label])}
            onClick={item.onClear}
            className="inline-flex size-4 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-background/70 hover:text-foreground"
          >
            <X className="size-3" aria-hidden="true" />
          </button>
        </span>
      ))}
      {onClearAll && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onClearAll}
          className="h-6 px-2 text-xs font-normal text-muted-foreground hover:text-foreground"
        >
          {tr("清除筛选")}
        </Button>
      )}
    </div>
  )
}

export function ListSort({ value, onValueChange, options }: { value: string; onValueChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return <IconMenu icon={<ArrowUpDown />} label={tr("排序")} value={value} onValueChange={onValueChange} options={options} />
}

// A filter beside the segments (owner, role): a MenuSelect as wide as its value, "all" first.
export function FilterSelect({ value, onValueChange, all, options, label }: {
  value: string
  onValueChange: (v: string) => void
  all: string
  options: { value: string; label: string }[]
  label: string
}) {
  return (
    <MenuSelect value={value} onValueChange={onValueChange} label={label} align="end" options={[{ value: "all", label: all }, ...options]} />
  )
}
