import * as React from "react"

import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"

// A box whose content scrolls under ScrollArea's floating bar, as the page itself does. A native
// scrollbar takes its width out of the content, so a list that outgrows its box jumps left when
// the bar appears; this one never moves what it holds.
// It bounds its height like any box (`max-h-80`, or `min-h-0 flex-1` in a flex column): as a
// flex column, the viewport shrinks to fit. The viewport's inner div is a block, because Radix
// draws it as a table, which grows to fit a long line instead of wrapping it.
export function ScrollBox({ className, ...props }: React.ComponentProps<typeof ScrollArea>) {
  return <ScrollArea className={cn("flex flex-col [&_[data-slot=scroll-area-viewport]>div]:block!", className)} {...props} />
}
