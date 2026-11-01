// A second-level page (an automation, a file, an integration, an MCP server, a skill), as the
// console draws one, composed from shadcn's Card only:
//
// - DetailHead: the entity's tile, its name with its state beside it, a meta line and an
//   optional description; its own controls (a switch, a ⋯) at the right.
// - DetailGrid: the page's main column and a 300-wide side column (one column under lg).
// - FactsCard: a card of label / value lines (the side column's details).
import * as React from "react"

import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { cn } from "@/lib/utils"

export function DetailHead({ media, title, badge, meta, desc, actions }: {
  media: React.ReactNode
  title: React.ReactNode
  badge?: React.ReactNode
  meta?: React.ReactNode
  desc?: React.ReactNode
  actions?: React.ReactNode
}) {
  return (
    <header className="flex items-start gap-4">
      <span className="grid size-12 shrink-0 place-items-center rounded-xl border bg-background text-sm font-medium [&_svg]:size-5">{media}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="truncate text-sm font-semibold">{title}</h2>
          {badge}
        </div>
        {meta && <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground [&>*+*]:before:mr-1.5 [&>*+*]:before:content-['·']">{meta}</div>}
        {desc && <p className="mt-1 max-w-prose text-sm text-text-secondary">{desc}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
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
        {action && <CardAction className="flex h-[1lh] items-center leading-snug">{action}</CardAction>}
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

// Opens a second-level page: the list's route plus the entity's id (#automations/41).
export const openDetail = (base: string, id: string | number) => { location.hash = `${base}/${id}` }
