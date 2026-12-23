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
import { pageCount, pageSpan } from "@/lib/paging"
import { useUrlState } from "@/lib/url-state"
import { Badge } from "@/components/ui/badge"
import * as React from "react"
import { ChevronLeft, ChevronRight, Ellipsis, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Pagination, PaginationContent, PaginationItem, PaginationEllipsis } from "@/components/ui/pagination"
import { Table, TableCell, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { tr } from "@/i18n"
import { badLogos, logoLoads } from "@/components/logo-tile"
import { IconTip, useMainPortalContainer } from "@/components/list-toolbar"

// `bare` draws a table as ItemRows are drawn (成员, whose rows hold controls and so stay a table):
// no column heads to see (they are still read out), a hairline from the name's left edge, and
// rounded hover states.
export function ListTable({ className, bare, ...props }: React.ComponentProps<typeof Table> & { bare?: boolean }) {
  const table = (
    <Table
      className={cn(
        "table-fixed [&_tbody_tr]:h-15 [&_td]:text-text-secondary [&_th]:h-10 [&_tbody_tr:has([data-slot=dropdown-menu-trigger][data-state=open])]:bg-transparent [&_tbody_tr:has([data-slot=dropdown-menu-trigger][data-state=open])>td]:bg-transparent",
        bare && "[&_th]:h-0 [&_th]:overflow-hidden [&_th]:py-0 [&_th]:text-[0px] [&_th]:leading-[0] [&_thead_tr]:border-0 [&_tbody_tr]:border-0 [&_tbody_tr]:bg-[linear-gradient(var(--border),var(--border))] [&_tbody_tr]:bg-[length:calc(100%-3.75rem)_1px] [&_tbody_tr]:bg-[position:right_0.5rem_bottom] [&_tbody_tr]:bg-no-repeat [&_tbody_tr[aria-hidden]]:bg-none [&_tbody_tr:hover]:bg-transparent [&_tbody_tr:not([aria-hidden]):hover>td]:bg-foreground/[0.04] [&_td:first-child]:rounded-l-xl [&_td:last-child]:rounded-r-xl",
        className,
      )}
      {...props}
    />
  )
  // Its rows reach 8px past the page's edges, as ItemRows do, so what they hold lines up with it.
  return bare ? <div className="-mx-2">{table}</div> : table
}

// Keep table semantics while sharing row activation and protecting nested controls.
// What opening a row will ask core for can be asked as soon as the pointer rests on it (80ms, so
// a pointer crossing the list asks for nothing) or the focus reaches it (session's warm): the
// page it opens usually has its answer already.
let dwell = 0
export const intent = (fn?: () => void) => fn && {
  onPointerEnter: () => { clearTimeout(dwell); dwell = window.setTimeout(fn, 80) },
  onPointerLeave: () => clearTimeout(dwell),
  onFocus: fn,
}

export function OpenableTableRow({ onOpen, onIntent, className, ...props }: Omit<React.ComponentProps<typeof TableRow>, "onClick" | "onKeyDown" | "tabIndex"> & { onOpen: () => void; onIntent?: () => void }) {
  return <TableRow {...props} {...intent(onIntent)} tabIndex={0}
    className={cn("cursor-pointer focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-info-border", className)}
    onClick={(e) => {
      const target = e.target as Element
      if (target.closest("button, a, input, select, textarea, [role=button], [role=checkbox], [role=combobox], [role=switch], [data-row-action]")) return
      onOpen()
    }}
    onKeyDown={(e) => {
      if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return
      e.preventDefault()
      if (!e.repeat) onOpen()
    }} />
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
for (const url of badLogos.keys()) logoLoads.set(url, "bad")

// The name cell: an optional kind icon (16) or tile/avatar, the name (14 medium, primary, one
// line) and a line under it (13, secondary).
export function NameCell({ media, icon, title, sub, subTitle, badge, mobileMeta }: {
  media?: React.ReactNode
  icon?: React.ReactNode
  title: React.ReactNode
  sub?: React.ReactNode
  subTitle?: string
  badge?: React.ReactNode
  mobileMeta?: React.ReactNode
}) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      {media}
      {icon && <span className="text-foreground [&_svg]:size-4">{icon}</span>}
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-1.5">
          <span title={typeof title === "string" ? title : undefined} className="min-w-0 truncate text-sm font-medium text-foreground">{title}</span>
          {badge}
        </div>
        {sub && <div title={subTitle ?? (typeof sub === "string" ? sub : undefined)} className={cn("truncate text-xs text-muted-foreground", mobileMeta != null && "max-sm:hidden")}>{sub}</div>}
        {mobileMeta != null && <div className="truncate text-xs text-muted-foreground sm:hidden">{mobileMeta}</div>}
      </div>
    </div>
  )
}

// Rows with no column heads, as 自定义's lists and 自动化, 资料库 and 成员 draw them. The rows share
// their columns (ItemRow takes them as a subgrid): every status starts at the same place, its
// icon under the one above, however long its word. Anything else in it takes the full width.
// `filler` keeps a paged list's height on its last page, so the pager doesn't jump.
export function ItemList({ children, filler = 0 }: { children: React.ReactNode; filler?: number }) {
  return <div className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] gap-x-3 [&>*]:col-span-full">
    {children}
    {filler > 0 && <div aria-hidden="true" style={{ height: filler * 60 }} />}
  </div>
}

export const LIST_SECTION_HEADER = "mb-2 flex min-h-9 items-center gap-2.5"
export const LIST_SECTION_TOGGLE = "-ms-[calc(var(--spacing)+1px)] h-auto min-h-9 min-w-0 justify-start gap-2.5 px-1 text-start text-sm font-semibold text-foreground aria-expanded:bg-transparent hover:bg-foreground/[0.04]"

export function ListSection({ id, title, count, action, children }: {
  id?: string
  title: string
  count: number
  action?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section id={id} className="min-w-0">
      <header className={LIST_SECTION_HEADER}>
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        <span className="text-xs tabular-nums text-muted-foreground">{count}</span>
        {action && <div className="ml-auto">{action}</div>}
      </header>
      <ItemList>{children}</ItemList>
    </section>
  )
}

// A row under 已接入 / 我的技能 carries no status at the right: its section already says it. What is
// wrong with it is said in red in the line under its name; a state that is neither fine nor wrong
// (已停用, 已弃用, 连接中…) leads that line.
export function stated(state: { tone: string; label: string }, meta: React.ReactNode, issue?: string | false | null): { meta: React.ReactNode; metaTone?: "danger" } {
  if (issue || state.tone === "bad") return { meta: issue || state.label, metaTone: "danger" }
  if (state.tone === "ok" || state.tone === "info") return { meta }
  return { meta: meta ? <>{state.label} · {meta}</> : state.label }
}

// The rows of 插件 / 技能 / MCP: what needs someone is a badge beside the name, and the line under
// it stays grey and says why.
export function flagged(state: { tone: string; label: string }, meta: React.ReactNode, reason?: string | false | null): { meta: React.ReactNode; badge?: React.ReactNode } {
  if (state.tone !== "warn" && state.tone !== "bad") return stated(state, meta)
  return { meta: reason || meta, badge: <Badge variant={state.tone === "warn" ? "warning" : "destructive"}>{state.label}</Badge> }
}

export function ItemRow({ media, title, badge, meta, mobileMeta, metaTone, status, action, menu, onOpen, onIntent }: {
  media?: React.ReactNode
  title: React.ReactNode
  // Beside the name (你, a draft mark).
  badge?: React.ReactNode
  meta?: React.ReactNode
  // What the line under the name says on a phone, where the facts at the right are not drawn.
  mobileMeta?: React.ReactNode
  metaTone?: "danger"
  status?: React.ReactNode
  // What the row needs from someone (重新连接), before its ⋯.
  action?: { label: string; pending?: boolean; onClick: () => void }
  menu?: React.ReactNode
  onOpen: () => void
  onIntent?: () => void
}) {
  return (
    <div {...intent(onIntent)} onClick={(e) => {
      // A control inside the row keeps its own click.
      const inner = (e.target as Element).closest("button, a, input, select, textarea, [role=button], [role=checkbox], [role=combobox], [role=switch], [data-row-action]")
      if (inner && inner !== e.currentTarget) return
      onOpen()
    }} className={cn("group relative -mx-2 grid min-h-[60px] cursor-pointer grid-cols-subgrid items-center rounded-xl px-2 py-2.5 has-[[data-row-open]:focus-visible]:outline-1 has-[[data-row-open]:focus-visible]:-outline-offset-1 has-[[data-row-open]:focus-visible]:outline-info-border after:absolute after:bottom-0 after:right-2 after:h-px after:bg-border hover:bg-foreground/[0.04]",
      media ? "after:left-14" : "after:left-2")}>
      {media && <div className="shrink-0">{media}</div>}
      <div className={cn("min-w-0", media ? "col-start-2" : "col-start-1", status || action ? "col-end-3" : "col-end-4")}>
        <div className="flex min-w-0 items-center gap-2"><button type="button" data-row-open="" onClick={onOpen} className="min-w-0 truncate text-left text-sm font-medium text-foreground outline-none">{title}</button>{badge}</div>
        {meta && <div className={cn("truncate text-xs", metaTone === "danger" ? "text-destructive" : "text-muted-foreground", mobileMeta != null && "max-sm:hidden")}>{meta}</div>}
        {mobileMeta != null && <div className="truncate text-xs text-muted-foreground sm:hidden">{mobileMeta}</div>}
      </div>
      {status && <div className="col-start-3 justify-self-start">{status}</div>}
      {action && <Button variant="secondary" size="sm" disabled={action.pending} onClick={action.onClick} className="col-start-3 justify-self-end">{action.label}</Button>}
      {menu && <div className="col-start-4" onClick={(e) => e.stopPropagation()}>{menu}</div>}
    </div>
  )
}

// A run log inside a detail page: a headless list like the others, its rows one line high and
// ruled edge to edge (they lead with a status, not a tile). What can be done with a run is in its ⋯.
// How it went and when are as wide as the longest of each on the page (the table lays itself out),
// 24 apart in either language; the column given RUN_REST takes what is left and truncates.
export const RUN_TABLE = "table-auto [&_tbody_tr]:h-12 [&_tbody_tr]:bg-[length:calc(100%-1rem)_1px] [&_td]:text-foreground"
export const RUN_FIT = "w-px pr-4"
export const RUN_REST = "w-full max-w-0"

// A fact at a row's right (a size, a date, a role): quiet, at a fixed width so it reads down as
// a column with no head over it. `title` says what it is on hover.
export function ItemFact({ className, ...props }: React.ComponentProps<"span">) {
  return <span className={cn("shrink-0 truncate text-sm text-muted-foreground tabular-nums", className)} {...props} />
}
export function ItemFacts({ children }: { children: React.ReactNode }) {
  return <div className="flex items-center gap-6">{children}</div>
}

export function ItemGrid({ children }: { children: React.ReactNode }) {
  return <div className="@container min-w-0">
    <div className="grid grid-cols-1 gap-x-8 @md:grid-cols-2">{children}</div>
  </div>
}

export function ItemCard({ media, title, desc, meta, onOpen, action, menu, onIntent }: {
  media: React.ReactNode
  title: React.ReactNode
  desc: string
  // What leads the line under the name (内置, 托管).
  meta?: string
  onOpen: () => void
  onIntent?: () => void
  // The one thing to do with it from the list (install, connect); left out for someone who may not.
  action?: { label: string; onClick: () => void; pending?: boolean; disabledReason?: string }
  // A row menu for the rare extra action; always shown, after the +.
  menu?: React.ReactNode
}) {
  return (
    <div {...intent(onIntent)} onClick={(e) => {
      const inner = (e.target as Element).closest("button, a, input, select, textarea, [role=button]")
      if (inner && inner !== e.currentTarget) return
      onOpen()
    }} className="group relative -mx-2 flex min-h-[60px] min-w-0 cursor-pointer items-start gap-3 rounded-xl px-2 py-3 has-[[data-row-open]:focus-visible]:outline-1 has-[[data-row-open]:focus-visible]:-outline-offset-1 has-[[data-row-open]:focus-visible]:outline-info-border hover:bg-foreground/[0.04] focus-within:bg-foreground/[0.04] after:absolute after:bottom-0 after:left-14 after:right-2 after:h-px after:bg-border">
      <div className="mt-0.5 shrink-0">{media}</div>
      <div className={cn("min-w-0 flex-1", menu && action ? "pr-[4.5rem]" : (menu || action) && "pr-9")}>
        <button type="button" data-row-open="" onClick={onOpen} className="block w-full truncate text-left text-sm font-medium text-foreground outline-none">{title}</button>
        <div className="truncate text-xs text-muted-foreground">{[meta, desc].filter(Boolean).join(" · ")}</div>
      </div>
      {(action || menu) && <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
        {action && <div className={cn("transition-opacity", action.disabledReason ? "opacity-45" : "opacity-75 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100")}>
          <IconTip label={action.disabledReason ?? action.label}>
            <Button size="icon" variant="secondary" className={cn("size-8 rounded-lg", action.disabledReason && "cursor-not-allowed")} aria-label={action.label}
              aria-disabled={action.disabledReason ? "true" : undefined} data-disabled={action.disabledReason ? "" : undefined}
              disabled={action.disabledReason ? undefined : action.pending}
              onClick={(e) => { e.stopPropagation(); if (!action.disabledReason) action.onClick() }}>
              <Plus />
            </Button>
          </IconTip>
        </div>}
        {menu && <div onClick={(e) => e.stopPropagation()}>{menu}</div>}
      </div>}
    </div>
  )
}

export type RowMenuItem =
  | { label: string; onSelect?: () => void; href?: string; destructive?: boolean; disabled?: boolean; icon?: React.ComponentType<{ className?: string }>; sub?: undefined }
  // A choice of one (a member's role): a submenu of radio items.
  | { label: string; icon?: React.ComponentType<{ className?: string }>; sub: { value: string; options: { value: string; label: string }[]; onValueChange: (value: string) => void } }
  | "separator"

// A row's ⋯ menu. A click on it never reaches the row's own click (which opens the row).
export function RowMenu({ items: given, label = tr("更多操作") }: { items: RowMenuItem[]; label?: string }) {
  const portalContainer = useMainPortalContainer()
  // A separator only ever stands between two items: callers leave out what the viewer may not do,
  // which can strand one at an end or beside another.
  const items = given.filter((it, i) => it !== "separator" || (given.slice(0, i).some((x) => x !== "separator") && given[i - 1] !== "separator" && given.slice(i + 1).some((x) => x !== "separator")))
  // Nothing this viewer may do with the row: no ⋯ rather than one that opens on nothing.
  if (!items.length) return null
  return (
    <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={label}><Ellipsis /></Button>
        </DropdownMenuTrigger>
        {/* As wide as its longest item: an action reads on one line. */}
        <DropdownMenuContent align="end" portalContainer={portalContainer} className="w-max min-w-40">
          {items.map((it, i) =>
            it === "separator" ? (
              <DropdownMenuSeparator key={i} />
            ) : it.sub ? (
              <DropdownMenuSub key={i}>
                <DropdownMenuSubTrigger className="whitespace-nowrap">{it.icon && <it.icon />}{it.label}</DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <DropdownMenuRadioGroup value={it.sub.value} onValueChange={(v) => { if (v !== it.sub.value) it.sub.onValueChange(v) }}>
                    {it.sub.options.map((o) => <DropdownMenuRadioItem key={o.value} value={o.value} className="whitespace-nowrap">{o.label}</DropdownMenuRadioItem>)}
                  </DropdownMenuRadioGroup>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            ) : it.href ? (
              <DropdownMenuItem key={i} asChild disabled={it.disabled} className="whitespace-nowrap"><a href={it.href}>{it.icon && <it.icon />}{it.label}</a></DropdownMenuItem>
            ) : (
              <DropdownMenuItem key={i} variant={it.destructive ? "destructive" : "default"} disabled={it.disabled} onSelect={it.onSelect} className="whitespace-nowrap">
                {it.icon && <it.icon />}{it.label}
              </DropdownMenuItem>
            ),
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}


// By default lists page at 10 rows; a last page of 5 or fewer joins the one before it.
// `resetKey` (the segment, a filter) sends it back to page 1.
export const PAGE_SIZE = 10
export const MAIN_LIST_PAGE_SIZE = 12
export function usePaged<T>(all: T[], resetKey?: unknown, size = PAGE_SIZE) {
  const [stored, store] = useUrlState("page", "1")
  // A changed filter starts again at page 1, in the address too.
  const [key, setKey] = React.useState(resetKey)
  if (key !== resetKey) { setKey(resetKey); store("1") }
  const pages = pageCount(all.length, size)
  // The page asked for holds in the address while the rows are still being read.
  const page = key === resetKey ? Math.min(Math.max(1, Math.floor(Number(stored)) || 1), pages) : 1
  const [start, end] = pageSpan(page, all.length, size)
  const rows = all.slice(start, end)
  // Once the rows are in, a page past the last one (a stale or shared link) is corrected in the address too.
  const stale = all.length > 0 && key === resetKey && stored !== "1" && stored !== String(page)
  React.useEffect(() => { if (stale) store(String(page)) }, [stale, page, store])
  return {
    rows, page, pages, total: all.length, start,
    // A short last page is topped up to a full page's height, so turning to it never shortens the page.
    filler: pages > 1 ? Math.max(0, size - rows.length) : 0,
    setPage: (p: number) => store(String(p)),
  }
}
// The same for a list core pages: the address holds the page, core holds the rows and the total.
// `total` is undefined while the first answer is out, and the page asked for is then kept.
export function useServerPaged(resetKey: unknown, size = PAGE_SIZE) {
  const [stored, store] = useUrlState("page", "1")
  const [key, setKey] = React.useState(resetKey)
  if (key !== resetKey) { setKey(resetKey); store("1") }
  const asked = key === resetKey ? Math.max(1, Math.floor(Number(stored)) || 1) : 1
  return {
    page: asked,
    size,
    setPage: (p: number) => store(String(p)),
    // What the pager draws, once core has said how many rows there are and which it sent.
    of: (total: number | undefined, shown: number) => {
      // Core's pages are all `size` long: no short tail joins the page before it, as a local list's does.
      const pages = total === undefined ? asked : Math.max(1, Math.ceil(total / size))
      const page = Math.min(asked, pages)
      return {
        rows: [] as never[], page, pages, total: total ?? 0, start: (page - 1) * size,
        filler: pages > 1 ? Math.max(0, size - shown) : 0,
        setPage: (p: number) => store(String(p)),
      }
    },
  }
}
// A page past the last (a stale or shared link, or rows removed since): back to the last one.
export function usePageWithin(page: number, total: number | undefined, size: number, setPage: (p: number) => void) {
  const last = total === undefined ? undefined : Math.max(1, Math.ceil(total / size))
  React.useEffect(() => { if (last !== undefined && page > last) setPage(last) }, [last, page, setPage])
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
// The one pager every list draws: where you are on the left; previous, the pages that can be
// reached (a list too long for all of them keeps the ends and the current one's neighbours),
// next on the right.
export function PagerBar({ label, pages, previous, next }: {
  // Where you are: the page and the total (a range of rows would not hold where rows fold).
  label: string
  pages: ({ n: number; active?: boolean; go?: () => void } | "gap")[]
  previous?: () => void; next?: () => void
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span className="text-xs text-muted-foreground tabular-nums">{label}</span>
      <Pagination aria-label={tr("分页")} className="mx-0 w-auto">
        <PaginationContent>
          <PaginationItem><Button variant="ghost" className="pl-1.5!" aria-label={tr("上一页")} disabled={!previous} onClick={previous}><ChevronLeft data-icon="inline-start" /><span className="hidden sm:block">{tr("上一页")}</span></Button></PaginationItem>
          {pages.map((p, i) => p === "gap"
            ? <PaginationItem key={`gap-${i}`}><PaginationEllipsis className="text-muted-foreground" /></PaginationItem>
            : <PaginationItem key={p.n}><Button variant={p.active ? "outline" : "ghost"} size="icon" aria-current={p.active ? "page" : undefined} className="tabular-nums" onClick={p.go}>{p.n}</Button></PaginationItem>)}
          <PaginationItem><Button variant="ghost" className="pr-1.5!" aria-label={tr("下一页")} disabled={!next} onClick={next}><span className="hidden sm:block">{tr("下一页")}</span><ChevronRight data-icon="inline-end" /></Button></PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  )
}

// The page numbers a pager shows: all of them, or for a long list the ends and the current one's neighbours.
export function pageItems(page: number, pages: number, go: (n: number) => void) {
  const shown = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => pages <= 7 || n === 1 || n === pages || Math.abs(n - page) <= 1)
  return shown.flatMap((n, i) => [...(i && n - shown[i - 1] > 1 ? ["gap" as const] : []), { n, active: n === page, go: () => go(n) }])
}

export function TablePager({ paged, searching = false }: { paged: Paged; searching?: boolean }) {
  const { page, pages } = paged
  const label = searching
    ? tr("这一页有 {0} 条匹配", [paged.rows.length])
    : tr("第 {0} 页，共 {1} 条", [page, paged.total])
  if (pages < 2) {
    if (searching && paged.rows.length > 0) {
      return <p className="text-xs text-muted-foreground tabular-nums">{label}</p>
    }
    return null
  }
  const items = pageItems(page, pages, paged.setPage)
  return <PagerBar label={label} pages={items}
    previous={page > 1 ? () => paged.setPage(page - 1) : undefined} next={page < pages ? () => paged.setPage(page + 1) : undefined} />
}
