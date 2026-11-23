import * as React from "react"
import { cn } from "cn"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("rounded-md bg-muted", className)}
      {...props}
    />
  )
}

// A page's skeleton: shapes that wait 300ms, fade in, and breathe as one (index.css).
// Skeletons that follow one another (the page's code arriving, then its data) are one wait: the
// later one keeps what is left of the 300ms, carries on the first's fade rather than starting over,
// and breathes in step with it (every group's breath keeps the same clock).
const WAIT = 300
const BREATH = 2000
let live = 0
let since = 0
let gone = -Infinity

function SkeletonGroup({ style, ...props }: React.ComponentProps<"div">) {
  const [start] = React.useState(() => {
    const now = performance.now()
    // Another skeleton is up, or one left a moment ago (a route settling between the two).
    const follows = live > 0 || now - gone < 300
    const waited = follows ? now - since : 0
    // Negative once the first has begun to show: the fade carries on from where that one was.
    return { now, follows, wait: Math.max(-200, WAIT - waited), phase: -(now % BREATH) }
  })
  React.useEffect(() => {
    if (!start.follows) since = start.now
    live++
    return () => { if (--live === 0) gone = performance.now() }
  }, [start])
  return (
    <div
      role="status"
      aria-busy="true"
      data-slot="skeleton-group"
      style={{ "--skeleton-wait": `${start.wait}ms`, "--skeleton-phase": `${start.phase}ms`, ...style } as React.CSSProperties}
      {...props}
    />
  )
}

export { Skeleton, SkeletonGroup }
