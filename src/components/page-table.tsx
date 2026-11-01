// The console's two table forms, composed from shadcn's own Table, DropdownMenu and Button
// (nothing here is a new primitive; it only fixes how the pages use them):
//
// - ListTable: rows you open (tasks, automations, files, people, integrations…). No box around
//   it, shadcn's own 8px cell padding (the name never touches the row's edge), 60-tall rows, the name 14 medium in the primary
//   ink (NameCell), every other cell in the secondary ink, columns left-aligned but numbers,
//   a ⋯ RowMenu last. Its layout is fixed: every column but the name has its own width (the
//   page's TableHead classes), the name takes the rest, so paging never moves a column.
// - CompactTable: records you read (a run log, invoices), in a Card: 8 above and below each
//   row, every cell in the primary ink.
import * as React from "react"
import { Ellipsis, Inbox } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious } from "@/components/ui/pagination"
import { Table, TableCell, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"

export function ListTable({ className, ...props }: React.ComponentProps<typeof Table>) {
  return (
    <Table
      className={cn(
        "table-fixed [&_tbody_tr]:h-15 [&_td]:text-text-secondary [&_th]:h-9",
        className,
      )}
      {...props}
    />
  )
}

export function CompactTable({ className, ...props }: React.ComponentProps<typeof Table>) {
  return (
    <Table
      className={cn(
        "[&_td]:py-2 [&_td]:text-foreground",
        "[&_th:first-child]:pl-0 [&_td:first-child]:pl-0 [&_th:last-child]:pr-0 [&_td:last-child]:pr-0",
        className,
      )}
      {...props}
    />
  )
}

// A select in a row or a settings line, as Claude draws one: the value and a caret with no
// hairline or fill until the pointer is on it (SelectTrigger's className).
export const GHOST_SELECT = "w-auto border-transparent bg-transparent shadow-none hover:bg-accent dark:bg-transparent dark:hover:bg-accent"

// A catalogue's tile: 36 square, the controls' 8px corner, a hairline, a mark or initial on it.
export function LogoTile({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg border bg-background text-sm font-medium text-foreground [&_svg]:size-4", className)}>
      {children}
    </span>
  )
}

// The name cell: an optional kind icon (16) or tile/avatar, the name (14 medium, primary, one
// line) and a line under it (13, secondary).
export function NameCell({ media, icon, title, sub, badge }: {
  media?: React.ReactNode
  icon?: React.ReactNode
  title: React.ReactNode
  sub?: React.ReactNode
  badge?: React.ReactNode
}) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      {media}
      {icon && <span className="text-foreground [&_svg]:size-4">{icon}</span>}
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-sm font-medium text-foreground">{title}</span>
          {badge}
        </div>
        {sub && <div className="truncate text-xs text-text-secondary">{sub}</div>}
      </div>
    </div>
  )
}

export type RowMenuItem =
  | { label: string; onSelect?: () => void; href?: string; destructive?: boolean; disabled?: boolean }
  | "separator"

// A row's ⋯ menu. A click on it never reaches the row's own click (which opens the row).
export function RowMenu({ items, label = "更多操作" }: { items: RowMenuItem[]; label?: string }) {
  return (
    <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={label}><Ellipsis /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-40">
          {items.map((it, i) =>
            it === "separator" ? (
              <DropdownMenuSeparator key={i} />
            ) : it.href ? (
              <DropdownMenuItem key={i} asChild disabled={it.disabled}><a href={it.href}>{it.label}</a></DropdownMenuItem>
            ) : (
              <DropdownMenuItem key={i} variant={it.destructive ? "destructive" : "default"} disabled={it.disabled} onSelect={it.onSelect}>
                {it.label}
              </DropdownMenuItem>
            ),
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

// The bar over a list page: the segmented filter with a count on each segment at the left,
// any more filters (FilterSelect) at the right. There is no search box here: the top bar's one
// search (⌘K, or /) finds anything on any page.
export function ListToolbar({ tabs, value, onValueChange, children }: {
  tabs: { value: string; label: string; count: number }[]
  value: string
  onValueChange: (v: string) => void
  children?: React.ReactNode
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Tabs value={value} onValueChange={onValueChange}>
        <TabsList>
          {tabs.map((t) => (
            <TabsTrigger key={t.value} value={t.value} className="gap-1.5 px-3">{t.label}<span className="text-muted-foreground tabular-nums">{t.count}</span></TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {children && <div className="ml-auto flex items-center gap-2">{children}</div>}
    </div>
  )
}

// A filter beside the segments (owner, role): the Select at the segments' 32 height, as wide as
// its value, "all" as the first option.
export function FilterSelect({ value, onValueChange, all, options, label }: {
  value: string
  onValueChange: (v: string) => void
  all: string
  options: { value: string; label: string }[]
  label: string
}) {
  return (
    <Select value={value} onValueChange={onValueChange}>
      <SelectTrigger className="w-auto gap-2 data-[size=default]:h-8" aria-label={label}><SelectValue /></SelectTrigger>
      <SelectContent align="end">
        <SelectItem value="all">{all}</SelectItem>
        {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}

// What a list shows when a segment or a filter leaves nothing in it.
export function NoMatch({ onClear }: { onClear?: () => void }) {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon"><Inbox /></EmptyMedia>
        <EmptyTitle>这里没有内容</EmptyTitle>
        <EmptyDescription>换个分段或筛选看看。</EmptyDescription>
      </EmptyHeader>
      {onClear && <EmptyContent><Button variant="outline" size="sm" onClick={onClear}>清除筛选</Button></EmptyContent>}
    </Empty>
  )
}

// Every list pages at 10 rows. `resetKey` (the segment, a filter) sends it back to page 1.
export const PAGE_SIZE = 10
export function usePaged<T>(all: T[], resetKey?: unknown) {
  const [at, setAt] = React.useState({ key: resetKey, page: 1 })
  const pages = Math.max(1, Math.ceil(all.length / PAGE_SIZE))
  const page = at.key === resetKey ? Math.min(at.page, pages) : 1
  const start = (page - 1) * PAGE_SIZE
  const rows = all.slice(start, start + PAGE_SIZE)
  return {
    rows, page, pages, total: all.length, start,
    // A short last page is topped up to 10 rows' height, so turning to it never shortens the page.
    filler: pages > 1 ? PAGE_SIZE - rows.length : 0,
    setPage: (p: number) => setAt({ key: resetKey, page: p }),
  }
}
type Paged = ReturnType<typeof usePaged>

// The empty rows that keep a short last page as tall as a full one (no borders, no hover).
export function FillerRows({ paged, cols }: { paged: Paged; cols: number }) {
  return Array.from({ length: paged.filler }, (_, i) => (
    <TableRow key={`filler-${i}`} aria-hidden="true" className="border-0 hover:bg-transparent">
      <TableCell colSpan={cols} />
    </TableRow>
  ))
}

// Under a list with more than one page: where you are on the left, the pages on the right.
export function TablePager({ paged }: { paged: Paged }) {
  if (paged.pages < 2) return null
  const go = (p: number) => (e: React.MouseEvent) => { e.preventDefault(); if (p >= 1 && p <= paged.pages) paged.setPage(p) }
  const off = "pointer-events-none opacity-50"
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-xs text-muted-foreground tabular-nums">第 {paged.start + 1}–{paged.start + paged.rows.length} 条，共 {paged.total} 条</span>
      <Pagination className="mx-0 w-auto">
        <PaginationContent>
          <PaginationItem><PaginationPrevious text="上一页" href="#" aria-disabled={paged.page === 1} className={paged.page === 1 ? off : ""} onClick={go(paged.page - 1)} /></PaginationItem>
          {Array.from({ length: paged.pages }, (_, i) => (
            <PaginationItem key={i}><PaginationLink href="#" isActive={paged.page === i + 1} className="tabular-nums" onClick={go(i + 1)}>{i + 1}</PaginationLink></PaginationItem>
          ))}
          <PaginationItem><PaginationNext text="下一页" href="#" aria-disabled={paged.page === paged.pages} className={paged.page === paged.pages ? off : ""} onClick={go(paged.page + 1)} /></PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  )
}
