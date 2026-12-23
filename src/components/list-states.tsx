// A list with nothing to show yet: empty, failed, no match, loading.
import { STEVIN_BLADES } from "@/components/brand"
import * as React from "react"
import { Skeleton, SkeletonGroup } from "@/components/ui/skeleton"
import { RotateCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { errorText } from "@/lib/api"
import { cn } from "@/lib/utils"
import { tr } from "@/i18n"
import { LIST_SECTION_HEADER } from "@/components/page-table"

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
export function ListSkeleton({ rows = 6, media = "tile", meta = "w-24", menu = true }: {
  rows?: number
  media?: "tile" | "status" | "none"
  meta?: string | null
  menu?: boolean
}) {
  return (
    <SkeletonGroup aria-label={tr("加载中")} className="flex flex-col">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="-mx-2 flex min-h-[60px] items-center gap-3 px-2 py-2.5">
          {media === "none" ? null : media === "status" ? (
            <>
              <Skeleton className="size-9 shrink-0 rounded-lg max-sm:hidden" />
              <Skeleton className="hidden size-4 shrink-0 rounded-full max-sm:block" />
            </>
          ) : <Skeleton className="size-9 shrink-0 rounded-lg" />}
          <div className="flex min-w-0 flex-1 flex-col gap-2"><Skeleton className="h-3.5 w-48 max-w-full" /><Skeleton className="h-3 w-72 max-w-full" /></div>
          {meta && <Skeleton className={cn("h-3.5 shrink-0 max-sm:hidden", meta)} />}
          {menu && <Skeleton className="mx-2 h-3.5 w-4 shrink-0" />}
        </div>
      ))}
    </SkeletonGroup>
  )
}
