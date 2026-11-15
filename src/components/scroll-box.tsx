import * as React from "react"

import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"

// A box whose content scrolls under ScrollArea's floating bar, as the page itself does. A native
// scrollbar takes its width out of the content, so a list that outgrows its box jumps left when
// the bar appears; this one never moves what it holds.
// It bounds its height like any box (`max-h-80`, or `min-h-0 flex-1` in a flex column): as a
// flex column, the viewport shrinks to fit. The viewport's inner div is a block, because Radix
// draws it as a table, which grows to fit a long line instead of wrapping it.
// The bar stops short of the box's top and bottom (BAR_INSET): a box is often the last thing in a
// rounded card, and a bar that runs to the very edge is drawn across the card's corner.
export const BAR_INSET = "[&>[data-slot=scroll-area-scrollbar][data-orientation=vertical]]:py-2"
export function ScrollBox({ className, ...props }: React.ComponentProps<typeof ScrollArea>) {
  return <ScrollArea className={cn("flex flex-col [&_[data-slot=scroll-area-viewport]>div]:block!", BAR_INSET, className)} {...props} />
}
