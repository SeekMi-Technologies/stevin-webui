import { MenuSelect } from "@/components/menu-select"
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
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious } from "@/components/ui/pagination"
import { Table, TableCell, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"
import { tr } from "@/i18n"

// `boxed`: drawn as the permissions table, in a rounded border with a grey header row (the
// catalogue pages: integrations, MCP, skills).
export function ListTable({ className, boxed, ...props }: React.ComponentProps<typeof Table> & { boxed?: boolean }) {
  const table = (
    <Table
      className={cn(
        "table-fixed [&_tbody_tr]:h-15 [&_td]:text-text-secondary [&_th]:h-10",
        boxed && "[&_thead]:bg-muted/50 [&_tbody_tr:last-child]:border-b-0 [&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-3",
        className,
      )}
      {...props}
    />
  )
  return boxed ? <div className="overflow-hidden rounded-xl border">{table}</div> : table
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
export function RowMenu({ items, label = tr("更多操作") }: { items: RowMenuItem[]; label?: string }) {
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

// A page with nothing in it yet (a first login), shadcn's Empty as Claude's projects page draws
// it: no box and no fill; a small line drawing on top (three outlined tiles and a fourth lifted
// out, grey, holding the page's icon), the title in grey, a line on what will be here, and the
// way in as a quiet grey button. `compact` for a filter that leaves nothing, or a preview that
// can't be shown.
function EmptyArt({ icon, compact }: { icon: React.ReactNode; compact?: boolean }) {
  const tile = "absolute rounded-[4px] border-2 border-foreground"
  // The drawing is 108 × 104 (the lifted tile and its shadow included); compact draws it at
  // three quarters inside a box of that size, so the title keeps its distance below.
  return (
    <div aria-hidden="true" className={cn("relative", compact ? "h-[4.875rem] w-[5.0625rem]" : "h-[6.5rem] w-[6.75rem]")}>
      <div className={cn("absolute top-0 left-0 h-[6.5rem] w-[6.75rem]", compact && "origin-top-left scale-75")}>
        <span className={cn(tile, "top-0 left-0 size-10 -rotate-2")} />
        <span className={cn(tile, "top-0 left-[2.375rem] size-10 rotate-1")} />
        <span className={cn(tile, "top-[2.375rem] left-0 size-10 rotate-1")} />
        <span className={cn(tile, "top-[3.25rem] left-[3.5rem] grid size-11 -rotate-6 place-items-center bg-muted text-foreground shadow-[3px_3px_0_0_var(--foreground)] [&_svg]:size-5")}>{icon}</span>
      </div>
    </div>
  )
}

export function PageEmpty({ icon, title, description, children, compact }: { icon: React.ReactNode; title: string; description: string; children?: React.ReactNode; compact?: boolean }) {
  return (
    <Empty className={cn("border-0 bg-transparent", compact ? "py-8" : "min-h-[60svh]")}>
      <EmptyHeader className="max-w-md gap-3">
        <EmptyMedia className="mb-4"><EmptyArt icon={icon} compact={compact} /></EmptyMedia>
        <EmptyTitle className={cn("font-normal text-muted-foreground", compact ? "text-base" : "text-lg")}>{title}</EmptyTitle>
        <EmptyDescription className="text-sm">{description}</EmptyDescription>
      </EmptyHeader>
      {children && <EmptyContent className="max-w-md">{children}</EmptyContent>}
    </Empty>
  )
}

// What a list shows when a segment or a filter leaves nothing in it.
export function NoMatch({ onClear }: { onClear?: () => void }) {
  return (
    <PageEmpty compact icon={<Inbox />} title={tr("这里没有内容")} description={tr("换个分段或筛选看看。")}>
      {onClear && <Button variant="secondary" onClick={onClear}>{tr("清除筛选")}</Button>}
    </PageEmpty>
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
      <span className="text-xs text-muted-foreground tabular-nums">{tr("第 {0}–{1} 条，共 {2} 条", [paged.start + 1, paged.start + paged.rows.length, paged.total])}</span>
      <Pagination className="mx-0 w-auto">
        <PaginationContent>
          <PaginationItem><PaginationPrevious text={tr("上一页")} href="#" aria-disabled={paged.page === 1} className={paged.page === 1 ? off : ""} onClick={go(paged.page - 1)} /></PaginationItem>
          {Array.from({ length: paged.pages }, (_, i) => (
            <PaginationItem key={i}><PaginationLink href="#" isActive={paged.page === i + 1} className="tabular-nums" onClick={go(i + 1)}>{i + 1}</PaginationLink></PaginationItem>
          ))}
          <PaginationItem><PaginationNext text={tr("下一页")} href="#" aria-disabled={paged.page === paged.pages} className={paged.page === paged.pages ? off : ""} onClick={go(paged.page + 1)} /></PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  )
}
