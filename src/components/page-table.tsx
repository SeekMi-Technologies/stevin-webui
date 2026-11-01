// The console's two table forms, composed from shadcn's own Table, DropdownMenu and Button
// (nothing here is a new primitive; it only fixes how the pages use them):
//
// - ListTable: rows you open (tasks, automations, files, people, integrations…). No box around
//   it, the head and rows on the page's edges, 60-tall rows, the name 14 medium in the primary
//   ink (NameCell), every other cell in the secondary ink, columns left-aligned but numbers,
//   a ⋯ RowMenu last.
// - CompactTable: records you read (a run log, invoices), in a Card: 8 above and below each
//   row, every cell in the primary ink.
import * as React from "react"
import { Ellipsis } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Table } from "@/components/ui/table"
import { cn } from "@/lib/utils"

export function ListTable({ className, ...props }: React.ComponentProps<typeof Table>) {
  return (
    <Table
      className={cn(
        "[&_tbody_tr]:h-15 [&_td]:text-text-secondary [&_th]:h-9",
        "[&_th:first-child]:pl-0 [&_td:first-child]:pl-0 [&_th:last-child]:pr-0 [&_td:last-child]:pr-0",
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
