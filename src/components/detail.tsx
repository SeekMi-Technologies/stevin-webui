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

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Kbd } from "@/components/ui/kbd"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { tr } from "@/i18n"

export function DetailHead({ media, title, editTitle, badge, toggle, meta, desc, actions }: {
  // The entity's tile.
  media?: React.ReactNode
  title: React.ReactNode
  editTitle?: { value: string; onChange: (v: string) => void; label: string; invalid?: boolean; placeholder?: string }
  badge?: React.ReactNode
  // On or off as a switch at the start of the meta line, its state named beside it (an
  // automation: ○ 已启用 | 周子航 创建于 10月21日); the page then needs no state badge.
  toggle?: { checked: boolean; onCheckedChange: (on: boolean) => void; on: string; off: string; label: string }
  meta?: React.ReactNode
  desc?: React.ReactNode
  actions?: React.ReactNode
}) {
  return (
    <header className="flex items-start gap-4">
      {media && <span className="grid size-12 shrink-0 place-items-center rounded-xl border bg-background text-base font-medium [&_svg]:size-5">{media}</span>}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          {editTitle ? (
            <Input value={editTitle.value} onChange={(e) => editTitle.onChange(e.target.value)} aria-label={editTitle.label} aria-invalid={editTitle.invalid || undefined}
              placeholder={editTitle.placeholder} autoFocus
              // Light, so the head doesn't jump: the title's own size and line, a field's outline
              // only on hover and focus.
              className="-ml-2 h-7 max-w-md border-transparent bg-transparent px-2 text-xl font-semibold shadow-none hover:border-input focus-visible:border-ring md:text-xl dark:bg-transparent" />
          ) : (
            <h2 className="truncate text-xl font-semibold">{title}</h2>
          )}
          {badge}
        </div>
        {toggle ? (
          <div className="flex min-h-5 flex-col items-start gap-x-2.5 gap-y-1 text-xs text-muted-foreground sm:flex-row sm:items-center">
            <label className="flex items-center gap-2">
              <Switch size="sm" checked={toggle.checked} onCheckedChange={toggle.onCheckedChange} aria-label={toggle.label} />
              <span className="text-text-secondary">{toggle.checked ? toggle.on : toggle.off}</span>
            </label>
            {meta && <><Separator orientation="vertical" className="hidden h-3.5! self-center! sm:block" /><Meta>{meta}</Meta></>}
          </div>
        ) : meta && <Meta>{meta}</Meta>}
        {desc && <p className="mt-1 max-w-prose text-sm text-text-secondary">{desc}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  )
}

const Meta = ({ children }: { children: React.ReactNode }) => (
  <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground [&>*+*]:before:mr-1.5 [&>*+*]:before:content-['·']">{children}</div>
)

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
export function EditActions({ onCancel, onSave, disabled: off, reason, saveLabel = tr("保存") }: { onCancel: () => void; onSave: () => void; disabled?: boolean; reason?: string; saveLabel?: string }) {
  const disabled = off || !!reason
  React.useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !disabled) { e.preventDefault(); onSave() } }
    window.addEventListener("keydown", on)
    return () => window.removeEventListener("keydown", on)
  }, [onSave, disabled])
  return <>
    {reason && <p role="status" className="hidden text-xs text-muted-foreground sm:block">{reason}</p>}
    <Button variant="outline" size="sm" onClick={onCancel}>{tr("取消")}</Button>
    <Tooltip>
      <TooltipTrigger asChild><Button size="sm" onClick={onSave} disabled={disabled}>{saveLabel}</Button></TooltipTrigger>
      <TooltipContent className="flex items-center gap-2">{saveLabel}<Kbd>⌘</Kbd><Kbd>Enter</Kbd></TooltipContent>
    </Tooltip>
  </>
}

// After a save, the shell redraws so the breadcrumb and ⌘K show the new name.
export const announceSaved = () => window.dispatchEvent(new CustomEvent("hl:saved"))

// Opens a second-level page: the list's route plus the entity's id (#automations/41).
export const openDetail = (base: string, id: string | number) => { location.hash = `${base}/${id}` }
