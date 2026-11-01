// The console's two table forms, composed from shadcn's own Table, DropdownMenu and Button
// (nothing here is a new primitive; it only fixes how the pages use them):
//
// - ListTable: rows you open (tasks, automations, files, people, integrations…). No box around
//   it, shadcn's own 8px cell padding (the name never touches the row's edge), 60-tall rows, the name 14 medium in the primary
//   ink (NameCell), every other cell in the secondary ink, columns left-aligned but numbers,
//   a ⋯ RowMenu last.
// - CompactTable: records you read (a run log, invoices), in a Card: 8 above and below each
//   row, every cell in the primary ink.
import * as React from "react"
import { Ellipsis, Inbox, Search } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Kbd } from "@/components/ui/kbd"
import { Table } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"

export function ListTable({ className, ...props }: React.ComponentProps<typeof Table>) {
  return (
    <Table
      className={cn(
        "[&_tbody_tr]:h-15 [&_td]:text-text-secondary [&_th]:h-9",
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

// The bar over a catalogue's ListTable (integrations, MCP, skills): the segmented filter with a
// count on each segment at the left, the search (focused with /) at the right.
export function ListToolbar({ tabs, value, onValueChange, query, onQueryChange, placeholder }: {
  tabs: { value: string; label: string; count: number }[]
  value: string
  onValueChange: (v: string) => void
  query: string
  onQueryChange: (q: string) => void
  placeholder: string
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
      <InputGroup className="w-full sm:ml-auto sm:w-64">
        <InputGroupInput data-search value={query} onChange={(e) => onQueryChange(e.target.value)} placeholder={placeholder} />
        <InputGroupAddon><Search /></InputGroupAddon>
        <InputGroupAddon align="inline-end"><Kbd>/</Kbd></InputGroupAddon>
      </InputGroup>
    </div>
  )
}

// What a catalogue shows when the search or the filter leaves nothing.
export function NoMatch({ onClear }: { onClear: () => void }) {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon"><Inbox /></EmptyMedia>
        <EmptyTitle>没有匹配的内容</EmptyTitle>
        <EmptyDescription>换个关键词，或者清除搜索再试。</EmptyDescription>
      </EmptyHeader>
      <EmptyContent><Button variant="outline" size="sm" onClick={onClear}>清除搜索</Button></EmptyContent>
    </Empty>
  )
}
