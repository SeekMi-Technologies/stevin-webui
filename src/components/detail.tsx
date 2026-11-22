import { toast } from "sonner"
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
import { Skeleton } from "@/components/ui/skeleton"
import { ChevronDown, ChevronUp, Ellipsis, Pencil } from "lucide-react"

import { LogoTile } from "@/components/page-table"
import { TopBar } from "@/components/top-bar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Kbd } from "@/components/ui/kbd"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"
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
    navigate(routeOf(next.pathname, next.hash, next.search), { search: next.search })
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

export function DetailHead({ media, title, editTitle, badge, toggle, meta, desc, actions }: {
  // The entity's tile.
  media?: React.ReactNode
  title: React.ReactNode
  editTitle?: { value: string; onChange: (v: string) => void; label: string; showLabel?: boolean; invalid?: boolean; placeholder?: string }
  badge?: React.ReactNode
  // On or off as a switch at the head's far right, after its other controls (⋯), as the
  // console's skill and plugin pages have it; the page then needs no state badge. `text`
  // names the state beside it, for a switch that needs saying (新建: 创建后启用).
  toggle?: { checked: boolean; onCheckedChange: (on: boolean) => void; label: string; text?: string }
  meta?: React.ReactNode
  desc?: React.ReactNode
  actions?: React.ReactNode
}) {
  // Not while the page is its own form: leaving would drop the draft.
  const step = editTitle ? null : stepOf()
  const titleId = React.useId()
  // A new record has no name yet: the shell's own heading (新建自动化) stands until it has one.
  const named = !editTitle || !!(editTitle.value || title)
  React.useEffect(() => {
    if (!named) return
    countHead(1)
    return () => countHead(-1)
  }, [named])
  return (
    <header className="flex flex-wrap items-start gap-4">
      {media && <LogoTile size="lg" framed>{media}</LogoTile>}
      <div className={cn("flex min-w-40 flex-1 flex-col gap-1", media && "min-h-12 justify-center")}>
        {editTitle?.showLabel && <FieldLabel htmlFor={titleId}>{editTitle.label}</FieldLabel>}
        {/* While the name is a field, the heading is still there for a screen reader. */}
        {editTitle && named && <h1 className="sr-only">{editTitle.value || title}</h1>}
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          {editTitle ? (
            <Input id={titleId} value={editTitle.value} onChange={(e) => editTitle.onChange(e.target.value)} aria-label={editTitle.showLabel ? undefined : editTitle.label} aria-invalid={editTitle.invalid || undefined}
              placeholder={editTitle.placeholder} autoFocus
              // Light, so the head doesn't jump: the title's own size and line, a field's outline
              // only on hover and focus.
              className="-ml-2 h-7 max-w-2xl border-transparent bg-transparent px-2 text-xl font-semibold shadow-none hover:border-input focus-visible:border-ring md:text-xl dark:bg-transparent" />
          ) : (
            <h1 className="text-xl font-semibold max-sm:line-clamp-2 max-sm:break-words sm:truncate">{title}</h1>
          )}
          {badge}
        </div>
        {meta && <Meta>{meta}</Meta>}
        {desc && <p className="mt-1 max-w-prose text-sm text-text-secondary">{desc}</p>}
      </div>
      {/* Centred on the tile (its 3rem), not pinned to the head's top, however long the meta or
          description under the name runs. */}
      {/* In the top bar, across from ← and the list's name: the head keeps its width for the
          name and the page's own controls. */}
      {step && <TopBar slot="actions"><HeadStep {...step} /></TopBar>}
      {(actions || toggle) && (
        <div className={cn("flex shrink-0 items-center gap-3", media && "h-12")}>
          {actions && <div className="group/head-actions flex items-center gap-2">{actions}</div>}
          {actions && toggle && <Separator orientation="vertical" className="h-5 data-vertical:self-center" />}
          {toggle && (
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              {toggle.text && <span className="hidden sm:inline">{toggle.text}</span>}
              <Switch checked={toggle.checked} onCheckedChange={toggle.onCheckedChange} aria-label={toggle.label} />
            </label>
          )}
        </div>
      )}
    </header>
  )
}

// Every item has its · in front, in a fixed 12-wide box; the row starts 12 to the left inside a
// clipped box, so the · that lands at the start of a line (the first, or one wrapped on a
// phone) falls outside and is never seen.
const Meta = ({ children }: { children: React.ReactNode }) => (
  <div className="overflow-hidden">
    <div className="-ml-3 flex flex-wrap items-center text-xs text-muted-foreground [&>*]:before:inline-block [&>*]:before:w-3 [&>*]:before:text-center [&>*]:before:content-['·']">{children}</div>
  </div>
)

// The head's controls, the same on every second-level page, all one height: 编辑 (an outline
// button; its pencil alone on a phone), any other button, then ⋯ (HeadMore: each item with its
// icon, a destructive one last below a line; bordered only beside another outline button, a
// ghost icon when alone), then a thin divider and the switch at the far right (DetailHead's
// toggle). A state that needs a word (已连接, 未连接) is a small status icon in the meta line
// (StatusBadge), never a badge beside the name.
export function HeadEdit({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="outline" onClick={onClick} aria-label={tr("编辑")} className="max-sm:w-8 max-sm:px-0">
      <Pencil data-icon="inline-start" className="max-sm:m-0" /><span className="max-sm:hidden">{tr("编辑")}</span>
    </Button>
  )
}

export function HeadMore({ children }: { children: React.ReactNode }) {
  // Every action left out (not this viewer's to do, or not this item's): no ⋯ that opens on nothing.
  if (!React.Children.toArray(children).length) return null
  return (
    <DropdownMenu>
      {/* A lone ⋯ stays ghost; its action group supplies an outline only beside another outline action. */}
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={tr("更多操作")}
              data-head-more=""
              className="data-[state=open]:bg-muted group-has-[[data-variant=outline]]/head-actions:border-border group-has-[[data-variant=outline]]/head-actions:bg-background dark:group-has-[[data-variant=outline]]/head-actions:border-input dark:group-has-[[data-variant=outline]]/head-actions:bg-input/30"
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
          <h3 className="flex items-center gap-2 text-base font-medium">{title}{count !== undefined && <Badge variant="outline" className="rounded-full font-normal tabular-nums">{count}</Badge>}</h3>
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

export function SidePanel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <Card className="gap-0 bg-sidebar py-0 ring-0"><CardContent className={cn("flex flex-col gap-5 p-5", className)}>{children}</CardContent></Card>
}
export function Prop({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-xs text-muted-foreground">{label}</h3>
      <div className="flex min-w-0 flex-col gap-2 [overflow-wrap:anywhere]">{children}</div>
    </section>
  )
}

export function DetailGrid({ children, aside, className }: { children: React.ReactNode; aside?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("grid items-start gap-6", aside && "lg:grid-cols-[minmax(0,1fr)_300px]", className)}>
      <div className="flex min-w-0 flex-col gap-6">{children}</div>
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
export function DetailSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label={tr("加载中")} className="flex flex-col gap-8">
      <div className="flex items-center gap-4"><Skeleton className="size-12 rounded-xl" /><div className="flex flex-col gap-2"><Skeleton className="h-5 w-64 max-w-full" /><Skeleton className="h-3 w-40" /></div></div>
      <div className="flex flex-col gap-6 lg:flex-row">
        <div className="flex min-w-0 flex-1 flex-col gap-6"><Skeleton className="h-28 w-full rounded-xl" /><Skeleton className="h-52 w-full rounded-xl" /></div>
        <Skeleton className="h-64 w-full shrink-0 rounded-xl lg:w-72" />
      </div>
    </div>
  )
}

// What stands in for a page of settings or blocks while core answers.
export function BlockSkeleton({ blocks = 3 }: { blocks?: number }) {
  return (
    <div role="status" aria-busy="true" aria-label={tr("加载中")} className="flex flex-col gap-6">
      {Array.from({ length: blocks }, (_, i) => (
        <div key={i} className="flex flex-col gap-3"><Skeleton className="h-4 w-32" /><Skeleton className="h-3 w-64 max-w-full" /><Skeleton className="h-16 w-full rounded-xl" /></div>
      ))}
    </div>
  )
}
