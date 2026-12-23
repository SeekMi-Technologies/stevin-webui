import { toast } from "@/lib/toast"
// A second-level page (an automation, a file, an integration, an MCP server, a skill), as the
// console draws one, composed from shadcn's Card only:
//
// - DetailHead: the entity's tile, its name with its state beside it, a meta line and an
//   optional description; its own controls (a switch, a ⋯) at the right.
// - DetailGrid: the page's main column and a 300-wide side column (one column under lg).
// - FactsCard: a card of label / value lines (the side column's details).
//
// Editing a second-level page happens in place: 编辑 in the head turns the page into its form
// (the name becomes an input in the head, each editable card shows its fields, read-only cards
// stay as they are) and the head's controls become 取消 and 保存 (EditActions; ⌘/Ctrl+Enter
// saves). Saving writes the change back and says so in a toast; 取消 drops the draft.
import * as React from "react"
import { Slot } from "radix-ui"
import { Skeleton, SkeletonGroup } from "@/components/ui/skeleton"
import { Check, ChevronDown, ChevronUp, CircleCheck, Ellipsis, Info, TriangleAlert } from "lucide-react"

import { LogoTile } from "@/components/logo-tile"
import { StatusIcon, type Tone } from "@/components/status"
import { TopBar } from "@/components/top-bar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Kbd } from "@/components/ui/kbd"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { tr } from "@/i18n"
import { navigate, normalizedRouteUrl, routeOf } from "@/lib/router"

// The list a second-level page was opened from, as it stood then (its segment, search and
// sort), by the addresses of its rows: what ↑ and ↓ in the page's head step through. Kept for
// the tab, so a reload of the page keeps its place; a page opened by its address alone has no
// list, and no arrows.
const LISTED = "stevin-listed:"
export function useListed(base: string, urls: string[]) {
  const key = urls.join("\n")
  React.useEffect(() => { try { sessionStorage.setItem(LISTED + base, key) } catch { /* private mode */ } }, [base, key])
}
function stepOf() {
  const route = routeOf(location.pathname, location.hash, location.search)
  let urls: string[] = []
  try { urls = (sessionStorage.getItem(LISTED + route.split("/")[0]) ?? "").split("\n").filter(Boolean) } catch { /* private mode */ }
  const at = urls.map(normalizedRouteUrl).indexOf(normalizedRouteUrl(location.pathname + location.search + location.hash))
  if (at < 0 || urls.length < 2) return null
  const to = (url?: string) => url ? () => {
    const next = new URL(url, location.origin)
    const listSearch = history.state?.listSearch
    navigate(routeOf(next.pathname, next.hash, next.search), {
      search: next.search,
      state: typeof listSearch === "string" ? { listSearch } : null,
    })
  } : undefined
  return { previous: to(urls[at - 1]), next: to(urls[at + 1]) }
}

// 上一条 / 下一条: ↑ and ↓, each off at its end of the list.
export function HeadStep({ previous, next }: { previous?: () => void; next?: () => void }) {
  const arrow = (label: string, go: (() => void) | undefined, icon: React.ReactNode) => (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* Off, it still takes the pointer, so its name shows. */}
        <Button variant="ghost" size="icon" aria-label={label} aria-disabled={!go} className={cn(!go && "opacity-40 hover:bg-transparent")} onClick={go}>{icon}</Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
  return (
    <div className="flex shrink-0 items-center">
      {arrow(tr("上一条"), previous, <ChevronUp />)}
      {arrow(tr("下一条"), next, <ChevronDown />)}
    </div>
  )
}

// A record's head is the page's h1. The shell asks whether one is on the page, and draws its
// own hidden h1 only when none is (a list has its visible one; a record still loading has none).
let heads = 0
const headListeners = new Set<() => void>()
const subscribeHeads = (on: () => void) => { headListeners.add(on); return () => { headListeners.delete(on) } }
const countHead = (by: number) => { heads += by; headListeners.forEach((on) => on()) }
export const useHasDetailHead = () => React.useSyncExternalStore(subscribeHeads, () => heads > 0, () => false)

const PHONE_WIDTH = "(max-width: 639px)"
const subscribePhoneWidth = (on: () => void) => {
  const query = window.matchMedia(PHONE_WIDTH)
  query.addEventListener("change", on)
  return () => query.removeEventListener("change", on)
}

export function DetailHead({ media, title, editTitle, badge, toggle, meta, status, desc, actions }: {
  // The entity's tile.
  media?: React.ReactNode
  title: React.ReactNode
  editTitle?: { value: string; onChange: (v: string) => void; label: string; showLabel?: boolean; invalid?: boolean; placeholder?: string; field?: boolean }
  badge?: React.ReactNode
  // On or off as a switch at the head's far right, after its other controls (⋯), as the
  // console's skill and plugin pages have it; the page then needs no state badge. `text`
  // names the state beside it, for a switch that needs saying (新建: 创建后启用).
  toggle?: { checked: boolean; onCheckedChange: (on: boolean) => void; label: string; text?: string }
  meta?: React.ReactNode
  status?: { tone: Tone; label: React.ReactNode }
  desc?: React.ReactNode
  actions?: React.ReactNode
}) {
  // Not while the page is its own form: leaving would drop the draft.
  const step = editTitle ? null : stepOf()
  const phone = React.useSyncExternalStore(subscribePhoneWidth, () => window.matchMedia(PHONE_WIDTH).matches, () => false)
  const controlsInTopBar = !!media && phone && !step && !editTitle
  const titleId = React.useId()
  // A new record has no name yet: the shell's own heading (新建自动化) stands until it has one.
  const named = !editTitle || !!(editTitle.value || title)
  React.useEffect(() => {
    if (!named) return
    countHead(1)
    return () => countHead(-1)
  }, [named])
  const controls = (status || actions || toggle) ? (
    <div className={cn("flex shrink-0 items-center has-[[data-variant=outline]]:[&>[data-head-status]]:h-8", controlsInTopBar ? "gap-1" : "gap-3", media && "sm:h-12")}>
      {status && <HeadStatus {...status} />}
      {actions && <div className="flex items-center gap-1">{actions}</div>}
      {actions && toggle && <Separator orientation="vertical" className="h-5 data-vertical:self-center" />}
      {toggle && (
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          {toggle.text && <span className="hidden sm:inline">{toggle.text}</span>}
          <Switch checked={toggle.checked} onCheckedChange={toggle.onCheckedChange} aria-label={toggle.label} />
        </label>
      )}
    </div>
  ) : null
  return (
    <header className={cn(media ? "flex flex-nowrap items-center gap-3" : "flex flex-wrap gap-4 items-start")}>
      {media && <LogoTile size="lg" framed>{media}</LogoTile>}
      <div className={cn("flex min-w-0 flex-1 flex-col gap-1", !media && "min-w-40", media && "justify-center gap-0", editTitle?.field && "gap-2")}>
        {editTitle?.showLabel && <FieldLabel htmlFor={titleId}>{editTitle.label}</FieldLabel>}
        {/* While the name is a field, the heading is still there for a screen reader. */}
        {editTitle && named && <h1 className="sr-only">{editTitle.value || title}</h1>}
        <div className={cn("flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1", media && "flex-nowrap")}>
          {editTitle ? (
            <Input id={titleId} value={editTitle.value} onChange={(e) => editTitle.onChange(e.target.value)} aria-label={editTitle.showLabel ? undefined : editTitle.label} aria-invalid={editTitle.invalid || undefined}
              placeholder={editTitle.placeholder} autoFocus
              // Light, so the head doesn't jump: the title's own size and line, a field's outline
              // only on hover and focus.
              // As a form field (a new record): the same grey box as the fields under it.
              className={editTitle.field ? undefined : cn("-ml-2 max-w-2xl border-transparent bg-transparent px-2 font-semibold shadow-none hover:border-input dark:bg-transparent", media ? "h-8 px-2 text-2xl focus-visible:border-info-border md:text-2xl" : "h-7 px-2 text-xl focus-visible:border-info-border md:text-xl")} />
          ) : (
            <h1 className={cn(media ? "min-w-0 flex-1 truncate text-[22px] leading-7 font-semibold tracking-[-0.015em] max-sm:line-clamp-2 max-sm:whitespace-normal" : "text-xl font-semibold tracking-[-0.01em]")}>{title}</h1>
          )}
          {badge}
        </div>
        {meta && <Meta truncateLast={!!media} className={media ? "mt-0.5 text-[13px] leading-5" : undefined}>{meta}</Meta>}
        {desc && <p className="mt-1 max-w-prose text-sm text-text-secondary">{desc}</p>}
      </div>
      {/* Centred on the tile (its 3rem), not pinned to the head's top, however long the meta or
          description under the name runs. */}
      {/* In the top bar, across from ← and the list's name: the head keeps its width for the
          name and the page's own controls. */}
      {step && <TopBar slot="actions"><HeadStep {...step} /></TopBar>}
      {controls && (controlsInTopBar ? <TopBar slot="actions">{controls}</TopBar> : controls)}
    </header>
  )
}

function HeadStatus({ tone, label }: { tone: Tone; label: React.ReactNode }) {
  return (
    <span data-head-status="" className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border border-border bg-transparent px-2.5 text-[13px] font-medium text-text-secondary">
      {tone === "ok" ? <Check className="size-3.5 shrink-0 text-success" aria-hidden="true" /> : <StatusIcon tone={tone} className="size-3.5" />}
      {label}
    </span>
  )
}

// Every item has its · in a fixed 12-wide box; the row starts 12 to the left inside a clipped box
// so the first separator (and one at the start of a wrapped line) falls outside.
function metaParts(children: React.ReactNode): React.ReactNode[] {
  return React.Children.toArray(children).flatMap((child) => {
    if (React.isValidElement<{ children?: React.ReactNode }>(child) && child.type === React.Fragment) return metaParts(child.props.children)
    // `value && <span/>` leaves "" behind when the value is empty; it is not a part.
    return typeof child === "string" && !child.trim() ? [] : [child]
  })
}

function metaText(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node)
  if (Array.isArray(node)) return node.map(metaText).join("")
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) return metaText(node.props.children)
  return ""
}

export const Meta = ({ children, className, truncateLast = false }: { children: React.ReactNode; className?: string; truncateLast?: boolean }) => {
  const parts = truncateLast ? metaParts(children) : []
  return (
    <div className="overflow-hidden">
      <div className={cn("-ml-3 flex min-w-0 flex-wrap items-center text-xs text-muted-foreground [&>*]:before:inline-block [&>*]:before:w-3 [&>*]:before:text-center [&>*]:before:content-['·']", truncateLast && "flex-nowrap", className)}>
        {truncateLast ? parts.map((part, index) => {
          const last = index === parts.length - 1
          const text = last ? metaText(part) : ""
          return <span key={index} title={text || undefined} className={cn("whitespace-nowrap", last ? "min-w-0 flex-1 truncate" : "shrink-0")}>{part}</span>
        }) : children}
      </div>
    </div>
  )
}

// The head's controls, the same on every second-level page: a state that needs a word is a small
// pill, then any one-icon action (HeadIcon), then ⋯ (HeadMore: each item with its icon, 编辑
// first, a destructive one last below a line; a ghost icon, no outline, on every page).

// An action of the head that is one icon: no outline and no words, the same as ⋯ beside it;
// what it does is in its tooltip.
export function HeadIcon({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={label} onClick={onClick} disabled={disabled}>{children}</Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

export function HeadMore({ children }: { children: React.ReactNode }) {
  // Every action left out (not this viewer's to do, or not this item's): no ⋯ that opens on nothing.
  if (!React.Children.toArray(children).length) return null
  return (
    <DropdownMenu>
      {/* ⋯ is the same on every page: no outline, whatever stands beside it. */}
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={tr("更多操作")}
              data-head-more=""
              className="data-[state=open]:bg-foreground/10"
            ><Ellipsis /></Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>{tr("更多操作")}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="min-w-44">{children}</DropdownMenuContent>
    </DropdownMenu>
  )
}

// A block of the page: its heading (and a count beside it, a line under it, something at its
// right) above its card.
export function PageBlock({ title, count, description, action, children }: { title: string; count?: number; description?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h3 className="flex items-center gap-2 text-base font-semibold">{title}{count !== undefined && <Badge variant="outline" className="rounded-full font-normal tabular-nums">{count}</Badge>}</h3>
          {description && <p className="text-xs text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

// The side of a second-level page: one grey panel (the sidebar's grey), each property a small
// label over its value (automations, integrations, MCP).
// A block of a detail page: a one-line head (its name, a quiet hint, an action) over its content.
export function Block({ title, hint, action, children }: { title: string; hint?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className="flex min-h-11 items-center gap-3 py-1.5 pr-2 pl-5 text-sm">
        <span className="shrink-0 font-medium">{title}</span>
        {hint && <span className="min-w-0 truncate text-xs text-muted-foreground tabular-nums">{hint}</span>}
        {action && <span className="ml-auto flex shrink-0 items-center">{action}</span>}
      </div>
      {children}
    </Card>
  )
}

// A part of a second-level page: its heading on the page itself (a quiet hint beside it,
// something at its right), then what it holds. Words (a description, a document) and fields
// stand on the page as they are; a list or a set of facts goes in a Panel.
export function Section({ title, hint, action, children }: { title: React.ReactNode; hint?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <div className="flex min-h-6 flex-wrap items-center gap-x-2.5 gap-y-1">
        <h2 className="flex shrink-0 items-center gap-2 text-sm leading-5 font-semibold text-foreground">{title}</h2>
        {hint && <span className="min-w-0 text-xs text-muted-foreground tabular-nums">{hint}</span>}
        {action && <span className="ml-auto flex shrink-0 items-center">{action}</span>}
      </div>
      {children}
    </section>
  )
}

// A grey block, no outline: the rows of a list (PanelRow, a hairline between them, inset from
// the block's edges) or anything else that is one thing.
export function Panel({ className, asChild, ...props }: React.ComponentProps<"div"> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "div"
  return <Comp className={cn("overflow-hidden rounded-xl border border-border bg-transparent px-4 text-sm", className)} {...props} />
}
export function PanelRow({ className, asChild, ...props }: React.ComponentProps<"div"> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "div"
  return <Comp className={cn("flex min-h-12 min-w-0 items-center gap-3 border-t py-2 first:border-t-0", className)} {...props} />
}

export const CONNECTION_ROW = "grid min-h-0 grid-cols-[8.5rem_minmax(0,1fr)] gap-4 border-t-0 py-1.5 text-[13px] leading-5 max-sm:grid-cols-[6.5rem_minmax(0,1fr)]"

export function ConnectionInfo({ name, status, note, actions, hint, hasRows, children }: {
  name: React.ReactNode
  status: { tone: Tone; label: React.ReactNode }
  // What the status means and what to do about it, under the name.
  note?: React.ReactNode
  actions?: React.ReactNode
  hint?: React.ReactNode
  hasRows: boolean
  children?: React.ReactNode
}) {
  const [open, setOpen] = React.useState(true)
  const attention = status.tone === "warn" ? "warning" : status.tone === "bad" ? "destructive" : null
  return (
    <Section title={tr("连接信息")} hint={hint}>
      <Collapsible open={open} onOpenChange={setOpen}>
        <Panel>
          <PanelRow data-connection-info-header="" className="min-h-11 gap-3 py-2.5">
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-2">
                <span className="truncate text-sm font-medium">{name}</span>
                {attention && <Badge variant={attention}>{status.label}</Badge>}
              </div>
              {note && <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">{note}</p>}
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-1.5">
              {!attention && <span className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
                {status.tone === "ok" && <Check className="size-3.5 text-success" />}
                {status.label}
              </span>}
              {actions}
              {hasRows && <CollapsibleTrigger asChild>
                <Button variant="ghost" size="icon" className="size-7 text-muted-foreground aria-expanded:bg-transparent aria-expanded:text-muted-foreground" aria-label={open ? tr("收起") : tr("展开")} aria-expanded={open}>
                  {open ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
                </Button>
              </CollapsibleTrigger>}
            </div>
          </PanelRow>
          {hasRows && <CollapsibleContent><div data-connection-info-rows="" className="border-t border-border/60 py-2.5">{children}</div></CollapsibleContent>}
        </Panel>
      </Collapsible>
    </Section>
  )
}

export function MeasuredClamp({ children, clampClassName, expanded = false, after }: {
  children: React.ReactNode
  clampClassName: string
  expanded?: boolean
  after?: (truncated: boolean) => React.ReactNode
}) {
  const ref = React.useRef<HTMLSpanElement>(null)
  const [truncated, setTruncated] = React.useState(false)
  React.useLayoutEffect(() => {
    const node = ref.current
    if (!node) return
    const measure = () => setTruncated(node.scrollHeight > node.clientHeight)
    measure()
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(measure)
    observer?.observe(node)
    return () => observer?.disconnect()
  }, [children, clampClassName, expanded])
  return <>
    <span ref={ref} className={cn("block w-full min-w-0", !expanded && clampClassName)}>{children}</span>
    {after?.(truncated)}
  </>
}

// What a page has to say about its state (connected, waiting on you, failed): the same pale block
// whatever it says, the tone only in its icon. Its heading, body in full width, then what to do
// about it on a line of its own. Under a section heading when the page files it under one.
const NOTE_ICON = {
  ok: <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" />,
  info: <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" />,
  warn: <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" />,
  bad: <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />,
}
export function InfoPanel({ section, tone = "info", title, body, actions, stacked = false, children }: {
  section?: string
  tone?: keyof typeof NOTE_ICON
  title: React.ReactNode
  body?: React.ReactNode
  actions?: React.ReactNode
  // The actions under the text instead of at its right: for the one thing the panel asks for.
  stacked?: boolean
  children?: React.ReactNode
}) {
  const inlineActions = !!actions && !children && !stacked
  const panel = (
    <Panel role={tone === "bad" ? "alert" : undefined} className={tone === "warn" ? "border-warning/25 bg-warning-soft/50" : undefined}>
      <PanelRow className={cn("gap-3.5 py-3", inlineActions ? "items-center max-sm:flex-col max-sm:items-start" : "items-start")}>
        <div className="flex min-w-0 flex-1 items-start gap-3">
          {NOTE_ICON[tone]}
          <div className="min-w-0 flex-1">
            <p className="text-sm leading-5 font-medium">{title}</p>
            {body != null && body !== "" && <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground [overflow-wrap:anywhere]">{body}</p>}
            {children && <div className="mt-3 flex flex-col gap-3">{children}</div>}
            {actions && !inlineActions && <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">{actions}</div>}
          </div>
        </div>
        {inlineActions && <div className="flex shrink-0 flex-wrap items-center gap-2 max-sm:pl-7">{actions}</div>}
      </PanelRow>
    </Panel>
  )
  return section ? <Section title={section}>{panel}</Section> : panel
}

// The side of a second-level page: its facts straight on the page, each a small label over its
// value. Under the main column on a narrow window, in two columns.
export function Facts({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("flex flex-col gap-5 text-[13px] leading-5 max-lg:grid max-lg:gap-x-10 max-lg:border-t max-lg:pt-6 sm:max-lg:grid-cols-2", className)}>{children}</div>
}
// A word in a fact's value (a category, a permission): a small grey tag.
export function FactTag({ className, ...props }: React.ComponentProps<typeof Badge>) {
  return <Badge variant="secondary" className={cn("h-5 rounded-full bg-secondary px-2 text-[11px] font-medium text-text-secondary", className)} {...props} />
}

export function SidePanel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <Card className="gap-0 bg-transparent py-0"><CardContent className={cn("flex flex-col gap-5 p-5", className)}>{children}</CardContent></Card>
}
export function Prop({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className="text-xs font-medium text-muted-foreground">{label}</h3>
      <div className="flex min-w-0 flex-col gap-1.5 [overflow-wrap:anywhere]">{children}</div>
    </section>
  )
}

// Plain top-level tabs include the spacing before page content.
export function DetailTabs<T extends string>({ value, onValueChange, tabs, label, className, variant = "divided", activationMode, end }: {
  value: T
  onValueChange: (value: T) => void
  tabs: readonly { id: T; label: string }[]
  label: string
  className?: string
  variant?: "divided" | "plain"
  activationMode?: React.ComponentProps<typeof Tabs>["activationMode"]
  end?: React.ReactNode
}) {
  const plain = variant === "plain"
  return (
    <Tabs value={value} onValueChange={(v) => onValueChange(v as T)} activationMode={activationMode} className={cn("min-w-0 gap-0", end && "data-horizontal:flex-row items-center justify-between gap-3", plain ? "mb-3 shrink-0" : "border-b", className)}>
      <TabsList
        variant="line"
        aria-label={label}
        className={cn(
          "max-w-full justify-start overflow-x-auto overflow-y-clip p-0 [scrollbar-width:none] group-data-horizontal/tabs:h-10 [&::-webkit-scrollbar]:hidden",
          // Offset the trigger's inline padding and 1px border to align its label with the page.
          plain ? "-ms-[calc(var(--spacing)+1px)] gap-4" : "gap-5",
        )}
      >
        {tabs.map((t) => (
          <TabsTrigger
            key={t.id}
            value={t.id}
            aria-controls={undefined}
            className={cn(
              "h-full flex-none gap-1.5 px-1 font-normal group-data-horizontal/tabs:after:-bottom-px data-active:font-medium",
              plain && "group-data-horizontal/tabs:after:inset-x-1 data-[state=inactive]:hover:after:opacity-25",
            )}
          >
            {t.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {end && <div className="flex shrink-0 items-center gap-1">{end}</div>}
    </Tabs>
  )
}

// A tab's content, mounted from its first visit on and only hidden after, so what is typed in it
// outlives a look at another tab.
export function TabPane({ active, children }: { active: boolean; children: React.ReactNode }) {
  const [seen, setSeen] = React.useState(active)
  if (active && !seen) setSeen(true)
  return seen ? <div className={active ? "contents" : "hidden"}>{children}</div> : null
}

export function DetailGrid({ children, aside, className, contentClassName }: { children: React.ReactNode; aside?: React.ReactNode; className?: string; contentClassName?: string }) {
  return (
    <div className={cn("grid items-start gap-6", aside && "lg:grid-cols-[minmax(0,1fr)_300px]", className)}>
      <div className={cn("flex min-w-0 flex-col gap-6", contentClassName)}>{children}</div>
      {aside && <aside className="flex min-w-0 flex-col gap-6">{aside}</aside>}
    </div>
  )
}

export function FactsCard({ title, description, action, rows }: {
  title: React.ReactNode
  description?: React.ReactNode
  action?: React.ReactNode
  rows: [React.ReactNode, React.ReactNode][]
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
        {action && <CardAction className="flex h-5.5 items-center">{action}</CardAction>}
      </CardHeader>
      <CardContent>
        <dl className="flex flex-col">
          {rows.map(([k, v], i) => (
            <div key={i} className="flex items-baseline justify-between gap-4 border-t py-2.5 first:border-t-0 first:pt-0 last:pb-0">
              <dt className="shrink-0 text-muted-foreground">{k}</dt>
              <dd className="min-w-0 text-right break-words">{v}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  )
}

// The head's controls while a page is being edited: 取消, then 保存 (also ⌘/Ctrl+Enter).
// With a reason, 保存 is off and the reason says, beside it, what is still missing.
export function EditActions({ onCancel, onSave, onBlocked, disabled, reason, saveLabel = tr("保存") }: { onCancel: () => void; onSave: () => void; onBlocked?: () => void; disabled?: boolean; reason?: string; saveLabel?: string }) {
  // 创建 / 保存 stays a solid, clickable button: while something is missing, a click says what
  // (a toast) and the page marks the field (onBlocked), instead of a greyed-out button and a
  // line of grey text beside it.
  const save = React.useCallback(() => {
    if (!reason) return onSave()
    onBlocked?.()
    toast.warning(reason)
  }, [reason, onSave, onBlocked])
  React.useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !disabled) { e.preventDefault(); save() } }
    window.addEventListener("keydown", on)
    return () => window.removeEventListener("keydown", on)
  }, [save, disabled])
  return <>
    <Button variant="outline" onClick={onCancel}>{tr("取消")}</Button>
    <Tooltip>
      <TooltipTrigger asChild><Button onClick={save} disabled={disabled}>{saveLabel}</Button></TooltipTrigger>
      <TooltipContent className="flex items-center gap-2">{saveLabel}<Kbd>⌘</Kbd><Kbd>Enter</Kbd></TooltipContent>
    </Tooltip>
  </>
}

// After a save, the shell redraws so the breadcrumb and ⌘K show the new name.
export const announceSaved = () => window.dispatchEvent(new CustomEvent("hl:saved"))

// Opens a second-level page: the list's route plus the entity's id (#automations/41).
export const openDetail = (base: string, id: string | number) => { navigate(`${base}/${id}`) }

// What stands in for a detail page while core answers: its head, then blocks beside a side panel.
// `tabs={false}` for a page known to have none (a file in 资料库): nothing is drawn where the tab
// line would be, so the page doesn't lose a row when it arrives.
// Shapes only: where the tab line and the side panel's rule will be, nothing is ruled yet.
export function DetailSkeleton({ tabs = true }: { tabs?: boolean }) {
  return (
    <SkeletonGroup aria-label={tr("加载中")} className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center gap-4">
        <Skeleton className="size-12 rounded-xl" />
        <div className="flex h-12 min-w-0 flex-1 flex-col justify-between max-sm:min-w-[calc(100%-4rem)]"><Skeleton className="h-7 w-64 max-w-full" /><Skeleton className="h-5 w-40" /></div>
        <Skeleton className="h-7 w-20 shrink-0 rounded-full" />
      </div>
      {tabs && <div className="-mt-3 -mb-2 flex h-10 items-end gap-5"><Skeleton className="mb-2 h-4 w-12" /><Skeleton className="mb-2 h-4 w-10" /></div>}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-6">
          <div className="flex flex-col gap-2"><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-11/12" /><Skeleton className="h-4 w-4/5" /></div>
          <Skeleton className="h-28 w-full rounded-xl bg-panel" />
        </div>
        <div className="flex flex-col gap-6 max-lg:grid max-lg:gap-x-10 max-lg:pt-6 sm:max-lg:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => <div key={i} className="flex flex-col gap-2"><Skeleton className="h-3 w-16" /><Skeleton className="h-4 w-32" /></div>)}
        </div>
      </div>
    </SkeletonGroup>
  )
}

// What stands in for a page of settings or blocks while core answers.
export function BlockSkeleton({ blocks = 3 }: { blocks?: number }) {
  return (
    <SkeletonGroup aria-label={tr("加载中")} className="flex flex-col gap-6">
      {Array.from({ length: blocks }, (_, i) => (
        <div key={i} className="flex flex-col gap-3"><Skeleton className="h-4 w-32" /><Skeleton className="h-3 w-64 max-w-full" /><Skeleton className="h-16 w-full rounded-xl" /></div>
      ))}
    </SkeletonGroup>
  )
}
// What stands in for a conversation or voice-call transcript while core answers:
// centered single-column message stream (max-w-[740px] on the caller) with alternating
// right-aligned user bubbles and left-aligned assistant paragraphs.
export function ConversationSkeleton() {
  return (
    <SkeletonGroup aria-label={tr("加载中")} className="flex flex-col gap-6 py-4">
      <div className="flex justify-end">
        <Skeleton className="h-10 w-52 max-w-[75%] rounded-2xl" />
      </div>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-11/12" />
        <Skeleton className="h-4 w-3/4" />
      </div>
      <div className="flex justify-end">
        <Skeleton className="h-10 w-64 max-w-[75%] rounded-2xl" />
      </div>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    </SkeletonGroup>
  )
}

// What stands in for the New chat page while its chunk arrives: matches the 640px centered
// StevinLogo + composer + recent activity rows without flashing on fast loads.
export function NewChatSkeleton() {
  return (
    <SkeletonGroup aria-label={tr("加载中")} className="flex flex-1 flex-col items-center px-6 pt-16 pb-16 sm:pt-24">
      <div className="w-full max-w-[640px]">
        <div className="mb-3.5 pl-1">
          <Skeleton className="h-5 w-24 rounded-md" />
        </div>
        <Skeleton className="h-[116px] w-full rounded-2xl" />
      </div>
      <div className="mt-10 flex w-full max-w-[640px] flex-col gap-1 pt-4">
        <div className="flex items-center justify-between px-2.5 pb-1">
          <Skeleton className="h-3.5 w-16" />
          <Skeleton className="h-3.5 w-12" />
        </div>
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex h-9 w-full items-center gap-2.5 px-2.5">
            <Skeleton className="size-3.5 shrink-0 rounded-full" />
            <Skeleton className={cn("h-3.5 max-w-full", i === 0 ? "w-56" : i === 1 ? "w-44" : i === 2 ? "w-64" : "w-48")} />
            <Skeleton className="ml-auto h-3 w-16 shrink-0" />
          </div>
        ))}
      </div>
    </SkeletonGroup>
  )
}
