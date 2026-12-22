import { STEVIN_BLADES } from "@/components/brand"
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
import { pageCount, pageSpan } from "@/lib/paging"
import { useUrlState } from "@/lib/url-state"
import { TopBar } from "@/components/top-bar"
import * as React from "react"
import { Skeleton, SkeletonGroup } from "@/components/ui/skeleton"
import { ArrowUpDown, ChevronLeft, ChevronRight, Ellipsis, ListFilter, Plus, RotateCw, Search, X } from "lucide-react"

import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Pagination, PaginationContent, PaginationItem, PaginationEllipsis } from "@/components/ui/pagination"
import { Table, TableCell, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Kbd } from "@/components/ui/kbd"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { errorText } from "@/lib/api"
import { cn } from "@/lib/utils"
import { tr } from "@/i18n"
import { typingTarget } from "@/lib/shortcuts"
import type { SimpleIcon } from "simple-icons"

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

// A catalogue's tile: 36 square, the controls' 8px corner. A logo stands on the page with no ground
// of its own; an icon or an initial keeps a quiet tile. `framed`
// (a detail page's head) keeps the tile around a logo too.
export function LogoTile({ children, className, size = "default", framed = false }: { children: React.ReactNode; className?: string; size?: "sm" | "default" | "lg"; framed?: boolean }) {
  return (
    <Avatar className={cn(
      "rounded-lg after:rounded-[inherit] after:mix-blend-normal",
      framed
        ? "bg-background after:border-border dark:bg-background dark:after:border-border"
        : "bg-muted after:border-border has-[[data-logo]]:bg-transparent! has-[[data-logo]]:after:border-transparent!",
      size === "sm" ? "size-6 rounded-md" : size === "lg" ? "size-12 rounded-xl" : "size-9", className)}><AvatarFallback className={cn("rounded-[inherit] bg-transparent font-medium text-muted-foreground", size === "sm" ? "text-xs [&_svg:not([data-logo])]:size-3.5" : size === "lg" ? "text-base [&_svg:not([data-logo])]:size-5" : "text-sm [&_svg:not([data-logo])]:size-4")}>{children}</AvatarFallback></Avatar>
  )
}

const LOGO_SIZE = { sm: "size-[18px]", default: "size-7", lg: "size-7" } as const

// A simple-icons mark in its brand colour; a near-black one (GitHub, Notion) takes the text
// colour in the dark theme.
export function LogoBrand({ icon, size = "default" }: { icon: SimpleIcon; size?: "sm" | "default" | "lg" }) {
  return <svg aria-hidden="true" data-logo="" viewBox="0 0 24 24" fill="currentColor" focusable="false" className={cn(LOGO_SIZE[size], "text-[color:var(--logo-brand-color)]", isDarkBrand(icon.hex) && "dark:text-foreground")} style={{ "--logo-brand-color": `#${icon.hex}` } as React.CSSProperties}><path d={icon.path} /></svg>
}

const darkBrands = new Map<string, boolean>()
function isDarkBrand(hex: string) {
  const cached = darkBrands.get(hex)
  if (cached !== undefined) return cached
  const linear = [0, 2, 4].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  const isDark = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2] < 0.05
  darkBrands.set(hex, isDark)
  return isDark
}

// Whether a logo image is one flat near-black (or near-white) mark, read from its pixels: such a
// mark is inverted on the ground it would vanish into. An image from another origin that does
// not allow reading (no CORS header) stays "mixed" and is shown as it is.
type LogoTone = "dark" | "light" | "mixed"
const logoTones = new Map<string, LogoTone>()
function readLogoTone(img: HTMLImageElement): LogoTone {
  try {
    const n = 32
    const canvas = document.createElement("canvas")
    canvas.width = canvas.height = n
    const ctx = canvas.getContext("2d", { willReadFrequently: true })
    if (!ctx) return "mixed"
    ctx.drawImage(img, 0, 0, n, n)
    const px = ctx.getImageData(0, 0, n, n).data
    let total = 0, dark = 0, light = 0, clear = 0
    for (let i = 0; i < px.length; i += 4) {
      const alpha = px[i + 3] / 255
      if (alpha < 0.1) { clear++; continue }
      const lum = (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255
      total += alpha
      if (lum < 0.22) dark += alpha
      else if (lum > 0.85) light += alpha
    }
    if (!total) return "mixed"
    if (dark / total > 0.92) return "dark"
    // A white mark only counts on a see-through ground: an opaque white square is a tile, not a mark.
    if (light / total > 0.92 && clear > n) return "light"
    return "mixed"
  } catch {
    return "mixed"
  }
}
function useLogoTone(src?: string | null) {
  const [, bump] = React.useReducer((n: number) => n + 1, 0)
  React.useEffect(() => {
    if (!src || logoTones.has(src)) return
    let live = true
    const probe = new Image()
    // Same-origin images are readable as they are; another origin's needs its CORS consent.
    if (new URL(src, location.href).origin !== location.origin) probe.crossOrigin = "anonymous"
    probe.onload = () => { logoTones.set(src, readLogoTone(probe)); if (live) bump() }
    probe.onerror = () => { logoTones.set(src, "mixed") }
    probe.src = src
    return () => { live = false }
  }, [src])
  return src ? logoTones.get(src) : undefined
}

// A logo image that may be slow or never load (an MCP's logo is its vendor's favicon, on a host
// we don't run): the fallback stands in the tile from the first paint, and the image takes its
// place only once it has arrived, so a tile is never blank while a far host answers. What a URL
// came to is kept for the session: the list and the detail page ask once, a dead one is not asked
// again.
const BAD_LOGO_KEY = "stevin-logo-bad"
const BAD_LOGO_TTL = 24 * 60 * 60 * 1000
const BAD_LOGO_LIMIT = 200
function readBadLogos(): Map<string, number> {
  try {
    const saved = JSON.parse(localStorage.getItem(BAD_LOGO_KEY) ?? "{}") as Record<string, unknown>
    const now = Date.now()
    const entries = Object.entries(saved)
      .filter((entry): entry is [string, number] => typeof entry[1] === "number" && Number.isFinite(entry[1]) && entry[1] <= now && now - entry[1] < BAD_LOGO_TTL)
      .sort((a, b) => a[1] - b[1])
      .slice(-BAD_LOGO_LIMIT)
    return new Map(entries)
  } catch {
    return new Map()
  }
}
const badLogos = readBadLogos()
const logoLoads = new Map<string, "ok" | "bad">()
for (const url of badLogos.keys()) logoLoads.set(url, "bad")

function recordBadLogo(url: string) {
  const now = Date.now()
  logoLoads.set(url, "bad")
  badLogos.set(url, now)
  for (const [savedUrl, at] of badLogos) {
    if (now - at >= BAD_LOGO_TTL) badLogos.delete(savedUrl)
  }
  if (badLogos.size > BAD_LOGO_LIMIT) {
    const oldest = [...badLogos.entries()].sort((a, b) => a[1] - b[1]).slice(0, badLogos.size - BAD_LOGO_LIMIT)
    for (const [savedUrl] of oldest) badLogos.delete(savedUrl)
  }
  try {
    localStorage.setItem(BAD_LOGO_KEY, JSON.stringify(Object.fromEntries(badLogos)))
  } catch { /* ignore */ }
}
// How long an image may take before the fallback shows: one that is cached or near arrives first,
// and its tile goes from empty to the logo without a letter flashing in between.
const LOGO_GRACE = 250
function useLogoLoad(src?: string | null): "ok" | "bad" | "wait" | "slow" {
  const [slow, setSlow] = React.useState<string>()
  const [, bump] = React.useReducer((n: number) => n + 1, 0)
  React.useLayoutEffect(() => {
    if (!src || logoLoads.has(src)) return
    let live = true
    const probe = new Image()
    probe.decoding = "async"
    probe.onload = () => { logoLoads.set(src, "ok"); if (live) bump() }
    probe.onerror = () => { recordBadLogo(src); if (live) bump() }
    probe.src = src
    // Already in the browser's memory: there before the first paint.
    if (probe.complete && probe.naturalWidth) { logoLoads.set(src, "ok"); bump(); return }
    const timer = window.setTimeout(() => { if (live) setSlow(src) }, LOGO_GRACE)
    return () => { live = false; window.clearTimeout(timer) }
  }, [src])
  if (!src) return "bad"
  return logoLoads.get(src) ?? (slow === src ? "slow" : "wait")
}

export function LogoImg({ src, fallback, size = "default" }: { src?: string | null; fallback: React.ReactNode; size?: "sm" | "default" | "lg" }) {
  const [failed, setFailed] = React.useState<string>()
  const load = useLogoLoad(src)
  const loaded = load === "ok" && failed !== src
  const tone = useLogoTone(loaded ? src : undefined)
  if (load === "wait") return null
  if (!src || !loaded) return <>{fallback}</>
  return <img data-logo="" src={src} alt="" decoding="async" className={cn(LOGO_SIZE[size], "object-contain", tone === "dark" && "dark:invert", tone === "light" && "invert dark:invert-0")} onError={() => { recordBadLogo(src); setFailed(src) }} />
}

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

export function ItemRow({ media, title, badge, meta, mobileMeta, metaTone, status, menu, onOpen, onIntent }: {
  media: React.ReactNode
  title: React.ReactNode
  // Beside the name (你, a draft mark).
  badge?: React.ReactNode
  meta?: React.ReactNode
  // What the line under the name says on a phone, where the facts at the right are not drawn.
  mobileMeta?: React.ReactNode
  metaTone?: "danger"
  status?: React.ReactNode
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
    }} className="group relative -mx-2 grid min-h-[60px] cursor-pointer grid-cols-subgrid items-center rounded-xl px-2 py-2.5 has-[[data-row-open]:focus-visible]:outline-1 has-[[data-row-open]:focus-visible]:-outline-offset-1 has-[[data-row-open]:focus-visible]:outline-info-border after:absolute after:bottom-0 after:left-14 after:right-2 after:h-px after:bg-border hover:bg-foreground/[0.04]">
      <div className="shrink-0">{media}</div>
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-2"><button type="button" data-row-open="" onClick={onOpen} className="min-w-0 truncate text-left text-sm font-medium text-foreground outline-none">{title}</button>{badge}</div>
        {meta && <div className={cn("truncate text-xs", metaTone === "danger" ? "text-destructive" : "text-muted-foreground", mobileMeta != null && "max-sm:hidden")}>{meta}</div>}
        {mobileMeta != null && <div className="truncate text-xs text-muted-foreground sm:hidden">{mobileMeta}</div>}
      </div>
      {status && <div className="col-start-3 justify-self-start">{status}</div>}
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
  meta?: React.ReactNode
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
    }} className="group relative -mx-2 flex min-h-[76px] min-w-0 cursor-pointer items-start gap-3 rounded-xl px-2 py-3 has-[[data-row-open]:focus-visible]:outline-1 has-[[data-row-open]:focus-visible]:-outline-offset-1 has-[[data-row-open]:focus-visible]:outline-info-border hover:bg-foreground/[0.04] focus-within:bg-foreground/[0.04] after:absolute after:bottom-0 after:left-14 after:right-2 after:h-px after:bg-border">
      <div className="mt-0.5 shrink-0">{media}</div>
      <div className={cn("min-w-0 flex-1", menu && action ? "pr-[4.5rem]" : (menu || action) && "pr-9")}>
        <button type="button" data-row-open="" onClick={onOpen} className="block w-full truncate text-left text-sm font-medium text-foreground outline-none">{title}</button>
        <div className="truncate text-xs text-text-secondary">{desc}</div>
        {meta && <div className="truncate text-xs text-muted-foreground">{meta}</div>}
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

function useMainPortalContainer() {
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

// A page with nothing in it yet (a first login), on shadcn's Empty: no box and no fill; Stevin's
// mark with one blade still to come, the title in grey, a line on what will be here, and the way
// in as a quiet grey button. `compact` for a segment with nothing in it, or a preview that can't
// be shown.
//
// The drawing is the mark's own three outlines, in place and at the mark's proportions: two
// filled in a pale grey, the third left as a dashed outline. It is the same on every page; the
// title says which page this is.
function EmptyArt() {
  return (
    <svg aria-hidden="true" viewBox="-3 -3 198 180" fill="none" className="h-20 w-[5.5rem] overflow-visible">
      {STEVIN_BLADES.map((d, i) => i === 1
        ? <path key={i} d={d} stroke="currentColor" strokeWidth={1.5} vectorEffect="non-scaling-stroke" strokeDasharray="3.5 3.5" strokeLinecap="round" className="text-muted-foreground/60" />
        : <path key={i} d={d} fill="currentColor" className="text-foreground/[.13]" />)}
    </svg>
  )
}

export function PageEmpty({ title, description, children, className }: {
  title?: string
  description: string
  children?: React.ReactNode
  compact?: boolean
  className?: string
}) {
  return (
    <Empty className={cn("justify-start border-0 bg-transparent pt-[clamp(4rem,18svh,11rem)]", className)}>
      <EmptyHeader className="max-w-md gap-3">
        <EmptyMedia className="mb-4"><EmptyArt /></EmptyMedia>
        {title && <EmptyTitle className="text-base font-medium text-foreground">{title}</EmptyTitle>}
        <EmptyDescription className="text-sm">{description}</EmptyDescription>
      </EmptyHeader>
      {children && <EmptyContent className="max-w-md">{children}</EmptyContent>}
    </Empty>
  )
}

// A list or a detail page that could not be read: the empty state's shape, saying what went wrong
// in plain words, with the way to try again.
export function LoadError({ title, description, error, retry }: { title: string; description?: string; error: unknown; retry?: () => void }) {
  return (
    <PageEmpty title={title} description={description ?? errorText(error)}>
      {retry && <Button variant="secondary" onClick={retry}><RotateCw data-icon="inline-start" />{tr("重试")}</Button>}
    </PageEmpty>
  )
}

// Compact empty states inside cards share one spacing and border treatment.
export function InlineEmpty({ children, className, embedded = false }: {
  children: React.ReactNode
  className?: string
  embedded?: boolean
}) {
  return (
    <Empty className={cn("flex-none gap-2 px-4 py-5", embedded ? "rounded-none border-0" : "rounded-lg border", className)}>
      <EmptyDescription className="[overflow-wrap:anywhere]">{children}</EmptyDescription>
    </Empty>
  )
}

// A search or a filter that leaves a list empty: one grey line where the rows would start, saying
// what was looked for. The field's ✕ and the filter chips above undo it, so there is no artwork
// and no button; `role="status"` reads the line out as the last row goes.
export function NoMatch({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p role="status" className={cn("mx-auto max-w-md px-4 pt-[clamp(3rem,14svh,8rem)] pb-8 text-center text-sm text-muted-foreground [overflow-wrap:anywhere]", className)}>{children}</p>
}
// A segment with nothing in it and nothing to blame: no search, no filter.
export function SegmentEmpty() {
  return <PageEmpty compact title={tr("这个分类下还没有内容")} description={tr("换一个分类看看。")} />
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

// What stands in for a list while core answers: a toolbar's worth, then rows of a mark, a name and a detail.
// A sectioned list (自定义's 插件 / 技能 / MCP) while core answers: the same shapes at the same
// sizes as what arrives — a section's heading and count, rows with a tile, a name, a line and a
// state at the right; then a second section as the two-column cards of what can be added.
// Shapes only, as in ListSkeleton: no rules between the rows.
export function SectionedListSkeleton({ rows = 4, cards = 4 }: { rows?: number; cards?: number }) {
  const head = (w: string) => <div className={LIST_SECTION_HEADER}><Skeleton className={cn("h-3.5", w)} /><Skeleton className="h-3 w-3" /></div>
  const NAME = ["w-24", "w-32", "w-20", "w-28"]
  const LINE = ["w-56", "w-40", "w-64", "w-48"]
  return (
    <SkeletonGroup aria-label={tr("加载中")} className="flex flex-col gap-6">
      {rows > 0 && <div className="min-w-0">
        {head("w-12")}
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="-mx-2 flex min-h-[60px] items-center gap-3 px-2 py-2.5">
            <Skeleton className="size-9 shrink-0 rounded-lg" />
            <div className="flex min-w-0 flex-1 flex-col gap-2"><Skeleton className={cn("h-3.5 max-w-full", NAME[i % 4])} /><Skeleton className={cn("h-3 max-w-full", LINE[i % 4])} /></div>
            <Skeleton className="h-3.5 w-16 shrink-0" />
            <Skeleton className="mx-2 h-3.5 w-4 shrink-0" />
          </div>
        ))}
      </div>}
      {cards > 0 && <div className="min-w-0">
        {head("w-12")}
        <div className="@container min-w-0">
          <div className="grid grid-cols-1 gap-x-8 @md:grid-cols-2">
            {Array.from({ length: cards }, (_, i) => (
              <div key={i} className="-mx-2 flex min-h-[76px] min-w-0 items-start gap-3 px-2 py-3">
                <Skeleton className="mt-0.5 size-9 shrink-0 rounded-lg" />
                <div className="flex min-w-0 flex-1 flex-col gap-2 pt-1"><Skeleton className={cn("h-3.5 max-w-full", NAME[(i + 1) % 4])} /><Skeleton className="h-3 w-4/5" /><Skeleton className="h-3 w-14" /></div>
              </div>
            ))}
          </div>
        </div>
      </div>}
    </SkeletonGroup>
  )
}

// A list while core answers: rows at the height ItemRow draws them, as shapes only. No rules
// between them: a rule is darker than a shape, so on a wait just over the 300ms it was the six
// rules that flashed, at places the real rows' rules then did not keep.
export function ListSkeleton({ rows = 6, media = "tile", meta = "w-24" }: {
  rows?: number
  media?: "tile" | "status"
  meta?: string | null
}) {
  return (
    <SkeletonGroup aria-label={tr("加载中")} className="flex flex-col">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="-mx-2 flex min-h-[60px] items-center gap-3 px-2 py-2.5">
          {media === "status" ? (
            <>
              <Skeleton className="size-9 shrink-0 rounded-lg max-sm:hidden" />
              <Skeleton className="hidden size-4 shrink-0 rounded-full max-sm:block" />
            </>
          ) : <Skeleton className="size-9 shrink-0 rounded-lg" />}
          <div className="flex min-w-0 flex-1 flex-col gap-2"><Skeleton className="h-3.5 w-48 max-w-full" /><Skeleton className="h-3 w-72 max-w-full" /></div>
          {meta && <Skeleton className={cn("h-3.5 shrink-0 max-sm:hidden", meta)} />}
          <Skeleton className="mx-2 h-3.5 w-4 shrink-0" />
        </div>
      ))}
    </SkeletonGroup>
  )
}
